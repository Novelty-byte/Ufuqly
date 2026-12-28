// The chat as the browser holds it: what the window shows, and the state it sends back each turn. It is
// one store shared by every page with the chat window, kept in sessionStorage so a reload (or Android
// dropping the tab) loses nothing, and gone when the tab closes, because students share phones.
import type { QuestionView } from "@/core/chat/flow";
import type { Facts } from "@/core/chat/facts";
import { introQuestion, planQuestion } from "@/core/chat/intro";
import type { ChatRecord } from "@/core/chat/records";
import type { ChatState, TurnInput, TurnResponse } from "@/core/chat/turn";
import type { Messages } from "@/messages/en";
import type { Lang } from "@/messages/lang";

export type LogItem = { role: "student"; text: string } | { role: "ufuqly"; reply: string; question: string; records: ChatRecord[] };

export type ChatStatus = "idle" | "sending" | "saving" | "turn_failed" | "turn_limited" | "save_failed";

export type ChatSession = {
  status: ChatStatus;
  /** Null until the first turn: the server starts a new state. */
  state: ChatState | null;
  log: LogItem[];
  question: QuestionView;
  /** The language the open question is written in. */
  lang: Lang;
  /** The turn being sent, kept so a failed one can be sent again. */
  pending: TurnInput | null;
};

export type TurnResult = Pick<TurnResponse, "state" | "reply" | "question" | "records" | "complete">;

export type ChatDeps = {
  sendTurn(body: { state: ChatState | null; input: TurnInput }): Promise<TurnResult>;
  /** Saves the profile, builds the plan from it and returns the plan's id. */
  savePlan(facts: Facts): Promise<string>;
  storage(): Pick<Storage, "getItem" | "setItem"> | null;
  /** The page's language; a change of language reloads the page. */
  language(): { lang: Lang; messages: Messages };
};

const KEY = "ufuqly-chat-v1";

export function newSession(lang: Lang, m: Messages): ChatSession {
  const question = introQuestion(m);
  return { status: "idle", state: null, log: [{ role: "ufuqly", reply: m.chat.greeting, question: question.text, records: [] }], question, lang, pending: null };
}

function restore(deps: ChatDeps): ChatSession {
  const { lang, messages } = deps.language();
  const fresh = () => newSession(lang, messages);
  try {
    const saved = JSON.parse(deps.storage()?.getItem(KEY) ?? "null") as Omit<ChatSession, "status"> | null;
    if (!saved || !Array.isArray(saved.log) || !Array.isArray(saved.question?.chips)) return fresh();
    // Nothing answered yet: the greeting starts again in the page's language.
    if (!saved.state && !saved.pending && (saved.lang ?? "en") !== lang) return fresh();
    // A reload in the middle of a turn: offer to send it again.
    return { ...saved, lang: saved.lang ?? "en", status: saved.pending ? "turn_failed" : "idle" };
  } catch {
    return fresh();
  }
}

export function createChatStore(deps: ChatDeps) {
  let session: ChatSession | null = null;
  const listeners = new Set<() => void>();
  const get = () => (session ??= restore(deps));

  function set(next: Partial<ChatSession>) {
    session = { ...get(), ...next };
    const { state, log, question, lang, pending } = session;
    try {
      deps.storage()?.setItem(KEY, JSON.stringify({ state, log, question, lang, pending }));
    } catch {
      // Storage is full or blocked: the chat still works until the page is reloaded.
    }
    listeners.forEach((listener) => listener());
  }

  const busy = () => get().status === "sending" || get().status === "saving";

  /** Runs the pending turn. Returns the plan's id once the student has confirmed and the plan is built. */
  async function run(input: TurnInput): Promise<string | null> {
    set({ status: "sending", pending: input });
    let result: TurnResult;
    try {
      result = await deps.sendTurn({ state: get().state, input });
    } catch (e) {
      set({ status: (e as { status?: number }).status === 429 ? "turn_limited" : "turn_failed" });
      return null;
    }
    const { state, reply, question, records, complete } = result;
    set({
      status: complete ? "saving" : "idle",
      state,
      log: [...get().log, { role: "ufuqly", reply, question: question?.text ?? "", records }],
      // After Looks right the summary stays, so the student can still fix something or try again.
      question: question ?? get().question,
      lang: question ? deps.language().lang : get().lang,
      pending: null,
    });
    if (!complete) return null;
    try {
      const id = await deps.savePlan(state.facts);
      set({ status: "idle", state: { ...state, planned: true }, question: planQuestion(deps.language().messages) });
      return id;
    } catch {
      set({ status: "save_failed" });
      return null;
    }
  }

  return {
    get,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** `shown` is what the student sees as their own message: the text, or the chip's label. */
    async send(input: TurnInput, shown: string): Promise<string | null> {
      if (busy()) return null;
      set({ log: [...get().log, { role: "student", text: shown }] });
      return run(input);
    },
    /** On the plan page: a chat that hasn't started in this tab picks up from the saved profile. `fresh`: another plan
     *  was opened from Google, so what this tab still knows belongs to the old one. */
    openPlan(facts: Facts, fresh = false) {
      if (get().state && !fresh) return;
      const { lang, messages } = deps.language();
      set({
        state: { v: 1, facts, turns: 1, sideRun: 0, focus: null, history: [], planned: true },
        log: [{ role: "ufuqly", reply: messages.chat.planGreeting, question: "", records: [] }],
        question: planQuestion(messages),
        lang,
        pending: null,
        status: "idle",
      });
    },
    /** After a change of language: the open question and its chips again, in the new one. */
    async translate() {
      const { lang } = deps.language();
      const { state, status } = get();
      if (!state || status !== "idle" || get().lang === lang) return;
      set({ status: "sending" });
      try {
        const { question } = await deps.sendTurn({ state, input: { type: "show" } });
        if (!question) return set({ status: "idle", lang });
        const log = get().log;
        const last = log.at(-1);
        const asked = last?.role === "ufuqly" && last.question ? [...log.slice(0, -1), { ...last, question: question.text }] : log;
        set({ status: "idle", question, lang, log: asked });
      } catch {
        set({ status: "idle" }); // the old words stay until the next turn brings new ones
      }
    },
    /** After "Delete my data": the answers in this tab go too. */
    forget() {
      const { lang, messages } = deps.language();
      set(newSession(lang, messages));
    },
    async retry(): Promise<string | null> {
      const { pending } = get();
      return busy() || !pending ? null : run(pending);
    },
  };
}
export type ChatStore = ReturnType<typeof createChatStore>;
