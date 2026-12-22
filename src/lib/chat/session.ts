// The chat as the browser holds it: what the window shows, and the state it sends back each turn. It is
// one store shared by every page with the chat window, kept in sessionStorage so a reload (or Android
// dropping the tab) loses nothing, and gone when the tab closes, because students share phones.
import type { QuestionView } from "@/core/chat/flow";
import type { Facts } from "@/core/chat/facts";
import { INTRO_QUESTION, PLAN_QUESTION } from "@/core/chat/intro";
import type { ChatRecord } from "@/core/chat/records";
import type { ChatState, TurnInput, TurnResponse } from "@/core/chat/turn";
import { messages } from "@/messages/en";

export type LogItem = { role: "student"; text: string } | { role: "ufuqly"; reply: string; question: string; records: ChatRecord[] };

export type ChatStatus = "idle" | "sending" | "saving" | "turn_failed" | "save_failed";

export type ChatSession = {
  status: ChatStatus;
  /** Null until the first turn: the server starts a new state. */
  state: ChatState | null;
  log: LogItem[];
  question: QuestionView;
  /** The turn being sent, kept so a failed one can be sent again. */
  pending: TurnInput | null;
};

export type TurnResult = Pick<TurnResponse, "state" | "reply" | "question" | "records" | "complete">;

export type ChatDeps = {
  sendTurn(body: { state: ChatState | null; input: TurnInput }): Promise<TurnResult>;
  /** Saves the profile, builds the plan from it and returns the plan's id. */
  savePlan(facts: Facts): Promise<string>;
  storage(): Pick<Storage, "getItem" | "setItem"> | null;
};

const KEY = "ufuqly-chat-v1";

export const NEW_SESSION: ChatSession = {
  status: "idle",
  state: null,
  log: [{ role: "ufuqly", reply: messages.chat.greeting, question: INTRO_QUESTION.text, records: [] }],
  question: INTRO_QUESTION,
  pending: null,
};

function restore(storage: ReturnType<ChatDeps["storage"]>): ChatSession {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null") as Omit<ChatSession, "status"> | null;
    if (!saved || !Array.isArray(saved.log) || !Array.isArray(saved.question?.chips)) return NEW_SESSION;
    // A reload in the middle of a turn: offer to send it again.
    return { ...saved, status: saved.pending ? "turn_failed" : "idle" };
  } catch {
    return NEW_SESSION;
  }
}

export function createChatStore(deps: ChatDeps) {
  let session: ChatSession | null = null;
  const listeners = new Set<() => void>();
  const get = () => (session ??= restore(deps.storage()));

  function set(next: Partial<ChatSession>) {
    session = { ...get(), ...next };
    const { state, log, question, pending } = session;
    try {
      deps.storage()?.setItem(KEY, JSON.stringify({ state, log, question, pending }));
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
    } catch {
      set({ status: "turn_failed" });
      return null;
    }
    const { state, reply, question, records, complete } = result;
    set({
      status: complete ? "saving" : "idle",
      state,
      log: [...get().log, { role: "ufuqly", reply, question: question?.text ?? "", records }],
      // After Looks right the summary stays, so the student can still fix something or try again.
      question: question ?? get().question,
      pending: null,
    });
    if (!complete) return null;
    try {
      const id = await deps.savePlan(state.facts);
      set({ status: "idle", state: { ...state, planned: true }, question: PLAN_QUESTION });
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
    /** On the plan page: a chat that hasn't started in this tab picks up from the saved profile. */
    openPlan(facts: Facts) {
      if (get().state) return;
      set({
        state: { v: 1, facts, turns: 1, sideRun: 0, focus: null, history: [], planned: true },
        log: [{ role: "ufuqly", reply: messages.chat.planGreeting, question: "", records: [] }],
        question: PLAN_QUESTION,
      });
    },
    /** After "Delete my data": the answers in this tab go too. */
    forget() {
      set(NEW_SESSION);
    },
    async retry(): Promise<string | null> {
      const { pending } = get();
      return busy() || !pending ? null : run(pending);
    },
  };
}
export type ChatStore = ReturnType<typeof createChatStore>;
