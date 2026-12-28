// One chat turn (UFUQLY_BUILD_NOTES.md section 5): code owns the flow and the facts. Call 1 reads the
// message, code checks the facts and picks the next question, call 2 writes the reply from what code
// gives it, code checks the reply and adds the question as the last line. Every Gemini step has a time
// limit and a fallback: call 1 → chips only; call 2 → the template reply.
import type { Messages } from "@/messages/en";
import { allowedLevels } from "../matcher";
import { resultClock, type ResultClock } from "../result-clock";
import type { BoardResultRow, IsoDate } from "../types";
import { applyFacts, checkFacts, describeFact, FACT_IDS, OTHER_BOARD, type FactCheck, type FactId, type Facts, type RawFacts } from "./facts";
import { applyChip, flowClock, nextQuestion, questionView, QUESTION_FOR, reAskView, reasonText, type BoardOption, type FlowContext, type QuestionId, type QuestionView, type TestQuestion, type ViewContext } from "./flow";
import { MESSAGE_MAX } from "./limits";
import { keepRecordIds, lookupQuery, type ChatRecord } from "./records";
import { checkReply, type ReplyFailure } from "./reply-check";
import { clockLines, formatRecord, templateReply, type ReplyContext, type Turn, type TurnKind } from "./reply";

// Raised from the notes' 4 s on 22 Dec 2026. Gemini usually answers in about 1 s, but in busy spells a
// request waits 5 s or more before it starts. A late or failed call is asked again beside the first one,
// of a second model with its own queue and quota.
export const CALL1_MS = 8000;
export const BACKUP_MS = 2000;
// Raised from the notes' 3 s to 6 s on 22 Dec 2026: live call 2 took 4–8 s most of the time.
export const CALL2_MS = 6000;
export const HISTORY_TURNS = 6;
export const TURN_TEXT_MAX = 700;
/** Side questions in a row before code tells Gemini to steer back (so the 3rd one steers back). */
export const SIDE_RUN_LIMIT = 2;
/** Typed at the summary card, these mean the same as tapping Looks right. */
const CONFIRMS =
  /^(yes|yeah|yep|ok|okay|correct|right|all good|(yes,? )?((it|that|this|all) )?looks (right|good|fine|correct)|(ji|jee)( ha+n)?|ha+n( ji)?|bilkul|((ji|jee|ha+n|sab),? )?(th?ee?k|sahi)( (hai|he|h|hy))?)[\s.!]*$/i;

/** "Yes", "haan ji", "main ne diya hai" to "Have you taken the SAT?". With a number, a "no" or a "but" in it, call 1 reads it. */
const SAYS_TAKEN = /^(yes|yeah|yep|yup|ji|jee|ha+n|i (have|did|took|gave)|i've|taken|done)\b|\b(diya|de chuk[aie])\b/i;
const SAYS_MORE = /\d|\?|n't|\b(no|not|never|nah?in?|nai|nhi|but|lekin|magar)\b/i;

export type ChatState = {
  v: 1;
  facts: Facts;
  turns: number;
  sideRun: number;
  focus: FactId | null;
  history: Turn[];
  /** The student's plan is built from exactly these facts. A changed fact brings the summary card back. */
  planned?: boolean;
  /** They said yes to this test, and its score is still open. */
  taken?: TestQuestion;
};
export const newChatState = (): ChatState => ({ v: 1, facts: {}, turns: 0, sideRun: 0, focus: null, history: [] });

export type TurnInput =
  | { type: "text"; text: string }
  | { type: "chip"; question: QuestionId; value: string | string[] }
  /** After a change of language: the open question again, in the new one. Nothing else changes. */
  | { type: "show" };

export const ASKS_ABOUT = ["result_date", "scholarships_or_competitions", "ufuqly", "other"] as const;
export type AsksAbout = (typeof ASKS_ABOUT)[number];

export type Call1Input = { message: string; questionId: QuestionId; question: string; recent: Turn[]; boards: readonly string[]; today: IsoDate };
export type Call1Result = { kind: TurnKind; facts: RawFacts; asks_about: AsksAbout | null; confidence: "high" | "medium" | "low" };
export type Call2Result = { reply: string; record_ids: string[] };

export type TurnDeps = {
  /** `backup` asks the second model. */
  readMessage(input: Call1Input, signal: AbortSignal, backup: boolean): Promise<Call1Result>;
  writeReply(ctx: ReplyContext, signal: AbortSignal, backup: boolean): Promise<Call2Result>;
  /**
   * Up to 3 verified records for the question (no browse-all): from the student's own shortlist once they
   * have a plan, otherwise those whose name matches. `query` is the message's words, ready for the match.
   */
  lookupRecords(query: string, levels: readonly string[], message: string): Promise<ChatRecord[]>;
  getHistory(board: string): Promise<readonly BoardResultRow[]>;
};

export type TurnOptions = { boards: readonly BoardOption[]; today: IsoDate; messages: Messages; call1Ms?: number; call2Ms?: number; backupMs?: number };

export type CallStatus = "skipped" | "ok" | "timeout" | "rate_limited" | "error" | "rejected";

export type TurnResponse = {
  state: ChatState;
  reply: string;
  /** The next question, always with its chips. Null once the student taps Looks right. */
  question: QuestionView | null;
  /** What the chat window shows: the reply, then the next question as the last line. */
  message: string;
  records: ChatRecord[];
  complete: boolean;
  trace: {
    kind: TurnKind | "chip";
    call1: CallStatus;
    call2: CallStatus;
    /** How long each call took, in milliseconds. */
    ms: { call1: number; call2: number };
    failures: ReplyFailure[];
    accepted: FactId[];
    refused: string[];
    steerBack: boolean;
  };
};

type Timed<T> = ({ ok: true; value: T } | { ok: false; status: "timeout" | "rate_limited" | "error" }) & { ms: number };

const isRateLimit = (e: unknown): boolean => (e instanceof AggregateError ? e.errors.some(isRateLimit) : (e as { status?: number } | null)?.status === 429);

/** Runs a Gemini step with a time limit. On timeout the request is aborted and the step falls back. */
export async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<Timed<T>> {
  const controller = new AbortController();
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Timed<T>>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ ok: false, status: "timeout", ms: elapsed() });
    }, ms);
  });
  const run = fn(controller.signal).then(
    (value): Timed<T> => ({ ok: true, value, ms: elapsed() }),
    (e): Timed<T> => ({ ok: false, status: isRateLimit(e) ? "rate_limited" : "error", ms: elapsed() }),
  );
  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs a step, and runs its backup beside it when it is late or fails. The first good answer wins and the
 * other request is aborted.
 */
export async function withBackup<T>(afterMs: number, fn: (signal: AbortSignal, backup: boolean) => Promise<T>, signal: AbortSignal): Promise<T> {
  const settled = new AbortController();
  const run = (backup: boolean) => fn(AbortSignal.any([signal, settled.signal]), backup);
  const first = run(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const second = new Promise<T>((resolve, reject) => {
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      clearTimeout(timer);
      if (signal.aborted) reject(signal.reason);
      else run(true).then(resolve, reject);
    };
    timer = setTimeout(start, afterMs);
    first.catch(start);
  });
  try {
    return await Promise.any([first, second]);
  } finally {
    clearTimeout(timer);
    settled.abort();
  }
}

const clip = (text: string) => text.slice(0, TURN_TEXT_MAX);
const addTurns = (history: Turn[], student: string, ufuqly: string): Turn[] =>
  [...history, { role: "student" as const, text: clip(student) }, { role: "ufuqly" as const, text: clip(ufuqly) }].slice(-HISTORY_TURNS);
const joinMessage = (reply: string, question: QuestionView | null) => [reply, question?.text ?? ""].filter(Boolean).join("\n\n");

/** The Result Clock for the chat's facts; null until the board and stage are known. */
export async function clockForFacts(facts: Facts, getHistory: TurnDeps["getHistory"], today: IsoDate): Promise<ResultClock | null> {
  if (facts.stage === "bachelors") {
    if (facts.resultMonth === undefined) return null;
    return resultClock({ board: null, stage: facts.stage, group: null, isPakistani: facts.isPakistani ?? true, expectedResultMonth: facts.resultMonth && `${facts.resultMonth}-01`, history: [], today });
  }
  if (!facts.board || !facts.stage) return null;
  let history: readonly BoardResultRow[] = [];
  if (facts.board !== OTHER_BOARD) {
    try {
      history = await getHistory(facts.board);
    } catch {
      return null; // without the board's dates, the clock (and the month question) waits
    }
  }
  return resultClock({
    board: facts.board === OTHER_BOARD ? null : facts.board,
    stage: facts.stage,
    group: facts.group ?? null,
    isPakistani: facts.isPakistani ?? true,
    expectedResultMonth: facts.resultMonth ? `${facts.resultMonth}-01` : null,
    history,
    today,
  });
}

export async function runTurn(previous: ChatState | null, input: TurnInput, deps: TurnDeps, opts: TurnOptions): Promise<TurnResponse> {
  const state = previous ?? newChatState();
  const { today, boards, backupMs = BACKUP_MS, messages } = opts;
  const t = messages.chat;
  const boardNames = boards.map((b) => b.name);

  const clockFor = (facts: Facts) => clockForFacts(facts, deps.getHistory, today);
  const viewCtx = (turns: number, clock: ResultClock | null, taken?: TestQuestion): ViewContext => ({ turns, ...flowClock(clock), boards, today, messages, taken });

  const prevClock = await clockFor(state.facts);
  const prevCtx = viewCtx(state.turns, prevClock, state.taken);
  const ask = (facts: Facts, ctx: FlowContext, focus: FactId | null, planned: boolean | undefined): QuestionId => {
    // the plan stands on these facts, so also a question that only October brings waits for a change
    return planned && !focus ? "plan" : nextQuestion(facts, ctx, focus);
  };
  const pending = ask(state.facts, prevCtx, state.focus, state.planned);
  const pendingView = questionView(pending, state.facts, prevCtx);
  const turns = state.turns + 1;
  const trace: TurnResponse["trace"] = { kind: "chip", call1: "skipped", call2: "skipped", ms: { call1: 0, call2: 0 }, failures: [], accepted: [], refused: [], steerBack: false };

  /** Stores checked facts and works out the next question (a refused value is asked again first). */
  async function settle(check: FactCheck & { taken?: TestQuestion }, focus: FactId | null) {
    const applied = applyFacts(state.facts, check.accepted);
    const accepted = Object.keys(check.accepted) as FactId[];
    const nextFocus = focus && accepted.includes(focus) ? null : focus;
    const clock = await clockFor(applied.facts);
    // an impossible score is still a yes
    const scored = check.refused.find((r) => r.reason === "score_range")?.fact as TestQuestion | undefined;
    const taken = check.taken ?? scored ?? (state.taken && accepted.includes(state.taken) ? undefined : state.taken);
    const ctx = viewCtx(turns, clock, taken);
    const planned = state.planned && JSON.stringify(applied.facts) === JSON.stringify(state.facts);
    const view = check.refused.length
      ? reAskView(check.refused[0], applied.facts, ctx)
      : questionView(ask(applied.facts, ctx, nextFocus, planned), applied.facts, ctx);
    trace.accepted = accepted;
    trace.refused = check.refused.map((r) => r.reason);
    return { ...applied, accepted, focus: nextFocus, clock, view, planned, taken };
  }

  if (input.type === "show") {
    return { state, reply: "", question: pendingView, message: pendingView.text, records: [], complete: false, trace };
  }

  // ---------- A tapped chip: no Gemini call ----------
  if (input.type === "chip") {
    const chip = applyChip(input.question, input.value, state.facts, prevCtx);
    const done = (reply: string, question: QuestionView | null, next: Partial<ChatState>, complete = false): TurnResponse => {
      const message = joinMessage(reply, question);
      return {
        state: { ...state, turns, sideRun: 0, history: addTurns(state.history, chip.label, message), ...next },
        reply,
        question,
        message,
        records: [],
        complete,
        trace,
      };
    };
    if (!chip.valid) return done(t.templates.unclear, pendingView, {});
    if (chip.complete) {
      // Looks right counts only when nothing is left to ask; otherwise the open question comes back.
      return pending === "summary" || pending === "plan" ? done(t.templates.complete, null, {}, true) : done("", pendingView, {});
    }
    if (chip.fix) {
      const ctx = viewCtx(turns, prevClock);
      return done(t.templates.fix, questionView(QUESTION_FOR[chip.fix], state.facts, ctx), { focus: chip.fix, taken: undefined });
    }
    if (input.question === "plan") return done("", questionView("summary", state.facts, viewCtx(turns, prevClock)), { planned: false });
    const s = await settle(chip, state.focus);
    const reply = s.changed.length ? t.templates.correction(t.list(s.changed.map((id) => describeFact(id, s.facts, messages) ?? ""))) : "";
    return done(reply, s.view, { facts: s.facts, focus: s.focus, planned: s.planned, taken: s.taken });
  }

  // ---------- A typed message ----------
  const text = input.text.trim().slice(0, MESSAGE_MAX);
  if (pending === "summary" && CONFIRMS.test(text)) {
    return runTurn(previous, { type: "chip", question: "summary", value: "looks_right" }, deps, opts);
  }
  if ((pending === "sat" || pending === "english") && state.taken !== pending && SAYS_TAKEN.test(text) && !SAYS_MORE.test(text)) {
    return runTurn(previous, { type: "chip", question: pending, value: "yes" }, deps, opts);
  }
  const recent = state.history.slice(-4);
  const asked: Call1Input = { message: text, questionId: pending, question: pendingView.text, recent, boards: boardNames, today };
  const call1 = await withTimeout(opts.call1Ms ?? CALL1_MS, (signal) =>
    withBackup(backupMs, (sig, backup) => deps.readMessage(asked, sig, backup), signal),
  );
  trace.ms.call1 = call1.ms;
  if (!call1.ok) {
    trace.call1 = call1.status;
    const message = joinMessage(t.templates.readFailed, pendingView);
    return {
      state: { ...state, turns, history: addTurns(state.history, text, message) },
      reply: t.templates.readFailed,
      question: pendingView,
      message,
      records: [],
      complete: false,
      trace: { ...trace, kind: "unclear" },
    };
  }
  trace.call1 = "ok";

  let kind: TurnKind = call1.value.kind;
  const usesFacts = kind === "answer" || kind === "correction" || kind === "question";
  let check: FactCheck = usesFacts ? checkFacts(call1.value.facts, { boards: boardNames, today, facts: state.facts }) : { accepted: {}, refused: [] };
  if (call1.value.confidence === "low") {
    // Low confidence: nothing is stored. A value that was only refused is still asked again with its reason.
    const onlyRefused = Object.keys(check.accepted).length === 0 && check.refused.length > 0;
    if (onlyRefused) kind = "answer";
    else {
      kind = "unclear";
      check = { accepted: {}, refused: [] };
    }
  }
  if ((kind === "answer" || kind === "correction") && Object.keys(check.accepted).length === 0 && check.refused.length === 0) kind = "unclear";
  const s = await settle(check, state.focus);
  // With a finished plan there is nothing to steer back to.
  const steerBack = kind === "question" && !s.planned && state.sideRun >= SIDE_RUN_LIMIT;
  trace.kind = kind;
  trace.steerBack = steerBack;

  // Sources for a side question: records, the Result Clock, or what Ufuqly is.
  const asks = call1.value.asks_about;
  let records: ChatRecord[] = [];
  const clock = kind === "question" ? clockLines(s.clock, messages) : [];
  const appFacts = kind === "question" && asks === "ufuqly";
  if (kind === "question" && (asks === "scholarships_or_competitions" || asks === "other" || asks === null)) {
    const levels = allowedLevels(s.facts.stage ?? "class_12");
    const lookup = async (message: string) => {
      try {
        return (await deps.lookupRecords(lookupQuery(message), levels, message)).slice(0, 3);
      } catch {
        return [];
      }
    };
    records = await lookup(text);
    // A follow-up ("what about its deadline") names nothing: use the previous side question.
    const previousQuestion = [...state.history].reverse().find((turn) => turn.role === "student")?.text;
    if (records.length === 0 && state.sideRun > 0 && previousQuestion) records = await lookup(previousQuestion);
  }
  const covered = records.length > 0 || appFacts || (asks === "result_date" && clock.length > 0);

  const changed = s.changed.map((id) => ({ was: describeFact(id, state.facts, messages) ?? "", now: describeFact(id, s.facts, messages) ?? "" }));
  const understood = s.accepted.filter((id) => !s.changed.includes(id)).map((id) => describeFact(id, s.facts, messages)).filter((p): p is string => p !== null);
  const template = (): string => {
    if (kind === "question" && !covered && !steerBack && asks === "result_date") {
      return [templateReply({ kind: "answer", understood, changed, records: [], clock: [], appFacts: false, steerBack: false }, messages), t.clock.needsInfo].filter(Boolean).join(" ");
    }
    return templateReply({ kind, understood, changed, records, clock: asks === "result_date" ? clock : [], appFacts, steerBack }, messages);
  };

  // Call 2 only when there is something to write from.
  const writes = kind === "off_topic" || (kind === "question" && covered) || ((kind === "answer" || kind === "correction") && s.accepted.length > 0);
  let reply = template();
  let cards = records;
  if (writes) {
    const ctx: ReplyContext = {
      kind,
      student_message: text,
      recent_turns: recent,
      known_facts: FACT_IDS.map((id) => describeFact(id, s.facts, messages)).filter((p): p is string => p !== null),
      understood_now: understood,
      changed,
      refused: check.refused.map((r) => ({ value: r.value, reason: reasonText(r, messages) })),
      next_question: s.view.text,
      steer_back: steerBack,
      records: records.map((r) => formatRecord(r, today, messages)),
      result_clock: clock,
      app_facts: appFacts ? [...t.appFacts] : [],
    };
    const call2 = await withTimeout(opts.call2Ms ?? CALL2_MS, (signal) => withBackup(backupMs, (sig, backup) => deps.writeReply(ctx, sig, backup), signal));
    trace.ms.call2 = call2.ms;
    if (!call2.ok) {
      trace.call2 = call2.status;
    } else {
      const result = checkReply(call2.value.reply, ctx, messages);
      trace.failures = result.failures;
      if (result.ok) {
        trace.call2 = "ok";
        reply = call2.value.reply.trim();
        const ids = keepRecordIds(call2.value.record_ids, records);
        // Beside a plan the records come from the shortlist, not from the question's words alone: a card
        // shows only when the reply is about it.
        if (ids.length || s.planned) cards = records.filter((r) => ids.includes(r.id));
      } else {
        trace.call2 = "rejected";
      }
    }
  }

  const message = joinMessage(reply, s.view);
  return {
    state: {
      v: 1,
      facts: s.facts,
      turns,
      sideRun: kind === "question" ? state.sideRun + 1 : 0,
      focus: s.focus,
      history: addTurns(state.history, text, message),
      planned: s.planned,
      taken: s.taken,
    },
    reply,
    question: s.view,
    message,
    records: cards,
    complete: false,
    trace,
  };
}
