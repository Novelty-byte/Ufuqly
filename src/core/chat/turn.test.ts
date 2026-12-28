import { messages } from "@/messages/en";
// The turn engine with fake Gemini calls: the fallbacks of UFUQLY_BUILD_NOTES.md section 5 (call 1 slow
// or failing → chips only; call 2 slow, failing or refused by the reply check → template reply).
import { describe, expect, it } from "vitest";
import type { ScholarshipRecord } from "./records";
import { newChatState, runTurn, type Call1Result, type Call2Result, type ChatState, type TurnDeps } from "./turn";

const boards = [
  { name: "Test Board", region: "Federal" },
  { name: "CAIE (Cambridge)", region: "International" },
];
const opts = { boards, today: "2026-12-22", messages, call1Ms: 40, call2Ms: 40 };
const record: ScholarshipRecord = {
  kind: "scholarship",
  id: "fixture-1",
  name: "Fixture Alpha Scholarship",
  provider: "Fixture Foundation",
  country: "UK",
  level: "bachelors",
  coverage: { tuition: "yes" },
  deadline: "2027-03-15",
  deadlineVaries: false,
  resultRule: "provisional_ok",
  minPct: 70,
  ageMax: null,
  groupsAllowed: null,
  fieldsOfStudy: null,
  testsNeeded: null,
  officialUrl: "https://alpha.example.org",
  freeToApply: true,
  lastChecked: "2026-12-01",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function deps(call1: Partial<Call1Result> | "slow" | "error", call2: Call2Result | "slow" | "error" = { reply: "Thanks, noted.", record_ids: [] }, found = [record]): TurnDeps & { lookups: string[] } {
  const lookups: string[] = [];
  return {
    lookups,
    async readMessage() {
      if (call1 === "slow") await sleep(200);
      if (call1 === "error") throw new Error("503");
      return { kind: "answer", facts: {}, asks_about: null, confidence: "high", ...(call1 as Partial<Call1Result>) };
    },
    async writeReply() {
      if (call2 === "slow") await sleep(200);
      if (call2 === "error") throw new Error("429");
      return call2 as Call2Result;
    },
    async lookupRecords(query) {
      lookups.push(query);
      return query.includes("alpha") ? found : [];
    },
    async getHistory() {
      return [];
    },
  };
}
const started: ChatState = { ...newChatState(), turns: 1, facts: { birthYear: 2008 } };
const text = (t: string) => ({ type: "text" as const, text: t });

describe("call 1 fallbacks", () => {
  it.each(["slow", "error"] as const)("call 1 %s → chips only for the same question", async (mode) => {
    const r = await runTurn(started, text("federal board"), deps(mode), opts);
    expect(r.trace.call1).toBe(mode === "slow" ? "timeout" : "error");
    expect(r.reply).toBe("Sorry, I couldn't read that just now. Tap an option below, or try again.");
    expect(r.question?.id).toBe("board");
    expect(r.question?.chips.length).toBeGreaterThan(1);
    expect(r.state.facts).toEqual(started.facts);
  });
});

describe("call 1 backup request", () => {
  const quick = { ...opts, call1Ms: 200, backupMs: 15 };
  const read: Call1Result = { kind: "answer", facts: { board: "Test Board" }, asks_about: null, confidence: "high" };
  /** Each request takes its next step: an answer after some ms, or an error. */
  function script(...steps: (number | { status: number })[]) {
    const signals: AbortSignal[] = [];
    const backups: boolean[] = [];
    const readMessage: TurnDeps["readMessage"] = async (_, signal, backup) => {
      const step = steps[signals.length];
      signals.push(signal);
      backups.push(backup);
      if (typeof step !== "number") throw Object.assign(new Error("api"), step);
      await sleep(step);
      return read;
    };
    return { signals, backups, deps: { ...deps({}), readMessage } };
  }

  it("asks once when the first request is on time", async () => {
    const s = script(1);
    expect((await runTurn(started, text("test board"), s.deps, quick)).trace.call1).toBe("ok");
    expect(s.signals).toHaveLength(1);
  });

  it("asks the second model beside a late request, uses the first answer and stops the other", async () => {
    const s = script(1000, 5);
    const r = await runTurn(started, text("test board"), s.deps, quick);
    expect(r.trace.call1).toBe("ok");
    expect(r.state.facts.board).toBe("Test Board");
    expect(r.trace.ms.call1).toBeLessThan(200);
    expect(s.signals.map((x) => x.aborted)).toEqual([true, true]);
    expect(s.backups).toEqual([false, true]);
  });

  it.each([503, 429])("asks the second model at once after error %i", async (status) => {
    const s = script({ status }, 1);
    const r = await runTurn(started, text("test board"), s.deps, { ...quick, backupMs: 10_000 });
    expect(r.trace.call1).toBe("ok");
    expect(s.backups).toEqual([false, true]);
  });

  it("falls back to chips when both fail, and says when it was the rate limit", async () => {
    const s = script({ status: 429 }, { status: 429 });
    const r = await runTurn(started, text("test board"), s.deps, quick);
    expect(r.trace.call1).toBe("rate_limited");
    expect(r.question?.id).toBe("board");
  });

  it("keeps waiting for the first request when the backup is refused", async () => {
    const s = script(60, { status: 429 });
    expect((await runTurn(started, text("test board"), s.deps, quick)).trace.call1).toBe("ok");
  });
});

describe("call 2 fallbacks", () => {
  const answer = { facts: { board: "Test Board", class: "class_12" } };

  it("uses Gemini's reply when it passes the check, with the next question as the last line", async () => {
    const r = await runTurn(started, text("test board, 2nd year"), deps(answer, { reply: "Got it, Test Board.", record_ids: [] }), opts);
    expect(r.trace.call2).toBe("ok");
    expect(r.message).toBe("Got it, Test Board.\n\nWhich group are you in?");
    expect(r.state.facts).toMatchObject({ board: "Test Board", stage: "class_12" });
  });

  it.each([
    ["slow", "timeout"],
    ["error", "error"],
  ] as const)("call 2 %s → template reply", async (mode, status) => {
    const r = await runTurn(started, text("test board, 2nd year"), deps(answer, mode), opts);
    expect(r.trace.call2).toBe(status);
    expect(r.reply).toBe("Got it: Test Board and Class 12 (2nd Year).");
  });

  it("call 2 refused by the reply check → template reply", async () => {
    const r = await runTurn(started, text("test board, 2nd year"), deps(answer, { reply: "Which group are you in?", record_ids: [] }), opts);
    expect(r.trace).toMatchObject({ call2: "rejected", failures: ["question"] });
    expect(r.reply).toBe("Got it: Test Board and Class 12 (2nd Year).");
  });
});

describe("side questions", () => {
  const question = { kind: "question" as const, asks_about: "scholarships_or_competitions" as const };

  it("answers from the looked-up records and keeps only record ids code passed in", async () => {
    const r = await runTurn(started, text("Fixture Alpha deadline"), deps(question, { reply: "Fixture Alpha Scholarship closes on 15 March 2027.", record_ids: ["fixture-1", "made-up"] }), opts);
    expect(r.trace.call2).toBe("ok");
    expect(r.records.map((x) => x.id)).toEqual(["fixture-1"]);
    expect(r.state.sideRun).toBe(1);
    expect(r.question?.id).toBe("board");
  });

  it("says it has no record without calling Gemini when nothing matches", async () => {
    const d = deps(question);
    const r = await runTurn(started, text("what about fulbright"), d, opts);
    expect(r.reply).toBe("I don't have a record that answers that, so please check the programme's official website.");
    expect(r.trace.call2).toBe("skipped");
  });

  it("looks up the previous question for a follow-up that names nothing", async () => {
    const d = deps(question, { reply: "Fixture Alpha Scholarship covers tuition.", record_ids: ["fixture-1"] });
    const first = await runTurn(started, text("tell me about fixture alpha"), d, opts);
    const second = await runTurn(first.state, text("what does it cover"), d, opts);
    expect(d.lookups).toEqual(["fixture alpha", "cover", "fixture alpha"]);
    expect(second.records.map((x) => x.id)).toEqual(["fixture-1"]);
  });

  it("steers back on the 3rd side question in a row, and resets after an answer", async () => {
    let state = started;
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const r = await runTurn(state, text("is there anything for nasa"), deps(question), opts);
      runs.push(r);
      state = r.state;
    }
    expect(runs.map((r) => r.trace.steerBack)).toEqual([false, false, true]);
    expect(runs[2].reply).toBe("Let's finish your plan first. You can ask me more after that.");
    const after = await runTurn(state, text("test board"), deps({ facts: { board: "Test Board" } }), opts);
    expect(after.state.sideRun).toBe(0);
  });

  it("works out the result date from the Result Clock once board and year are known, or says it needs them", async () => {
    const r = await runTurn(started, text("when is my result"), deps({ kind: "question", asks_about: "result_date" }), opts);
    expect(r.reply).toBe("I'll work out your result date once I know your board and year.");
  });
});

describe("other turns", () => {
  it("asks a refused value again with its reason, without calling Gemini", async () => {
    const state: ChatState = { ...started, facts: { birthYear: 2008, board: "Test Board", group: "ics", stage: "class_12" } };
    const r = await runTurn(state, text("got 140% lol"), deps({ facts: { marks_percent: 140 } }), opts);
    expect(r.message).toBe("Marks are out of 100. What were your Part I marks, as a percentage?");
    expect(r.trace).toMatchObject({ call2: "skipped", refused: ["marks_over_100"] });
  });

  it("still asks a refused value again when call 1 has low confidence", async () => {
    const state: ChatState = { ...started, facts: { birthYear: 2008, board: "Test Board", group: "ics", stage: "class_12" } };
    const r = await runTurn(state, text("ielts 12"), deps({ confidence: "low", facts: { ielts: 12 } }), opts);
    expect(r.trace.refused).toEqual(["score_range"]);
    expect(r.question?.text).toMatch(/^IELTS scores go from 0 to 9/);
  });

  it("treats low confidence and answers with nothing usable as unclear: chips for the same question", async () => {
    const low = await runTurn(started, text("idk"), deps({ confidence: "low", facts: { board: "Test Board" } }), opts);
    expect(low.reply).toBe("No problem. Pick an option below, or type it in your own words.");
    expect(low.state.facts.board).toBeUndefined();
    expect(low.question?.id).toBe("board");
  });

  it("handles chips without Gemini: answers, corrections, fixing a fact and Looks right", async () => {
    const d = deps("error", "error");
    const board = await runTurn(started, { type: "chip", question: "board", value: "Test Board" }, d, opts);
    expect(board.message).toBe("Which group are you in?");
    const fix = await runTurn(board.state, { type: "chip", question: "summary", value: "fix:board" }, d, opts);
    expect(fix.message).toBe("Sure, let's fix that.\n\nWhich board are you studying with?");
    const fixed = await runTurn(fix.state, { type: "chip", question: "board", value: "CAIE (Cambridge)" }, d, opts);
    expect(fixed.reply).toBe("Updated: CAIE (Cambridge).");
    expect(fixed.question?.id).toBe("citizenship");
    expect(fixed.state.focus).toBeNull();
    // Looks right doesn't count while a question is still open
    const early = await runTurn(fixed.state, { type: "chip", question: "summary", value: "looks_right" }, d, opts);
    expect(early).toMatchObject({ complete: false, question: { id: "citizenship" } });
  });

  it("finishes on Looks right, tapped or typed, once nothing is left to ask", async () => {
    const d = deps("error", "error");
    const facts = {
      birthYear: 2008,
      board: "Test Board",
      group: "ics" as const,
      stage: "finished" as const,
      marks: { basis: "final" as const, pct: 81, grades: null, unknown: false },
      countries: ["GB"],
      fields: [],
      budget: "none" as const,
      english: null,
    };
    const state: ChatState = { ...started, facts };
    expect((await runTurn(state, { type: "chip", question: "summary", value: "looks_right" }, d, opts)).complete).toBe(true);
    for (const typed of ["yes", "Looks good!", "yes, it looks right", "ok"]) {
      expect((await runTurn(state, text(typed), d, opts)).complete, typed).toBe(true);
    }
    for (const typed of ["yes but my marks are 85", "looks wrong"]) {
      expect((await runTurn(state, text(typed), d, opts)).complete, typed).toBe(false);
    }
    // the same words answer nothing while a question is open
    expect((await runTurn(started, text("yes"), d, opts)).complete).toBe(false);
  });
});

describe("beside a finished plan", () => {
  const facts: ChatState["facts"] = {
    birthYear: 2008,
    board: "Test Board",
    group: "pre_medical",
    stage: "class_12",
    marks: { basis: "part1", pct: 88, grades: null, unknown: false },
    resultMonth: "2027-08",
    countries: ["GB"],
    fields: ["medicine"],
    budget: "none",
    english: null,
  };
  const planned: ChatState = { ...newChatState(), turns: 9, facts, planned: true };

  it("answers side questions without asking for the summary again, however many there are", async () => {
    const d = deps({ kind: "question", asks_about: "scholarships_or_competitions" }, { reply: "It covers tuition.", record_ids: ["fixture-1"] });
    const r = await runTurn({ ...planned, sideRun: 5 }, text("what does alpha cover?"), d, opts);
    expect(r.question).toMatchObject({ id: "plan", text: "" });
    expect(r.trace.steerBack).toBe(false);
    expect(r.records.map((x) => x.id)).toEqual(["fixture-1"]);
    expect(r.state.planned).toBe(true);
  });

  it("shows no card when the reply isn't about any record", async () => {
    const d = deps({ kind: "question", asks_about: "scholarships_or_competitions" }, { reply: "I don't have that information.", record_ids: [] });
    expect((await runTurn(planned, text("is alpha hard to get?"), d, opts)).records).toEqual([]);
  });

  it("a correction shows the summary card again, and Looks right builds the plan again", async () => {
    const d = deps({ kind: "correction", facts: { marks_percent: 91 } });
    const changed = await runTurn(planned, text("actually I got 91%"), d, opts);
    expect(changed.question?.id).toBe("summary");
    expect(changed.state).toMatchObject({ planned: false, facts: { marks: { pct: 91 } } });
    const confirmed = await runTurn(changed.state, { type: "chip", question: "summary", value: "looks_right" }, d, opts);
    expect(confirmed.complete).toBe(true);
  });

  it("Change my details opens the summary card", async () => {
    const r = await runTurn(planned, { type: "chip", question: "plan", value: "change" }, deps({}), opts);
    expect(r.question?.id).toBe("summary");
    expect(r.question?.chips.length).toBeGreaterThan(5);
  });
});

describe("yes to a test", () => {
  const facts: ChatState["facts"] = { birthYear: 2008, isPakistani: true, board: "Test Board", group: "pre_engineering", stage: "class_12", resultMonth: "2027-08", marks: { basis: "part1", pct: 80, grades: null, unknown: false }, countries: ["US"], fields: [], budget: "none" };
  const atSat: ChatState = { ...newChatState(), turns: 9, facts: { ...facts, english: null } };
  const never = deps("error");

  it("a tap on Yes asks for the SAT score, and the score is stored", async () => {
    const yes = await runTurn(atSat, { type: "chip", question: "sat", value: "yes" }, never, opts);
    expect(yes.message).toBe("What was your SAT score, out of 1600?");
    expect(yes.question?.chips.map((c) => c.label)).toEqual(["No score yet"]);
    expect(yes.state.facts.sat).toBeUndefined();
    const scored = await runTurn(yes.state, text("1450"), deps({ facts: { sat: 1450 } }), opts);
    expect(scored.state.facts.sat).toBe(1450);
    expect(scored.state.taken).toBeUndefined();
    expect(scored.question?.id).toBe("summary");
  });

  it.each(["yes", "Yes!", "haan", "ji haan", "main ne diya hai", "I have"])("typing %s is the same as tapping Yes, without Gemini", async (said) => {
    const r = await runTurn(atSat, text(said), never, opts);
    expect(r.question?.text).toBe("What was your SAT score, out of 1600?");
    expect(r.trace.call1).toBe("skipped");
  });

  it.each(["yes, 1450", "ji nahi", "nahi diya", "yes but no score yet", "haan lekin score nahi aaya", "yes?"])("%s says more than yes: Gemini reads it", async (said) => {
    const r = await runTurn(atSat, text(said), deps({ facts: { no_sat: true } }), opts);
    expect(r.trace.call1).toBe("ok");
    expect(r.state.facts.sat).toBeNull();
  });

  it("no score yet ends the question, and an impossible score asks for the score again", async () => {
    const yes = await runTurn(atSat, text("yes"), never, opts);
    const none = await runTurn(yes.state, { type: "chip", question: "sat", value: "not_yet" }, never, opts);
    expect(none.state.facts.sat).toBeNull();
    expect(none.question?.id).toBe("summary");
    expect(none.question?.chips.map((c) => c.label)).toContain("SAT: no SAT score yet");
    const wrong = await runTurn(atSat, text("sat 2400"), deps({ facts: { sat: 2400 } }), opts);
    expect(wrong.question?.text).toBe("SAT scores go from 400 to 1600. What was your SAT score, out of 1600?");
  });

  it("an unclear answer keeps asking for the score, and fixing it later starts from the first question", async () => {
    const yes = await runTurn(atSat, text("yes"), never, opts);
    const lost = await runTurn(yes.state, text("hmm"), deps({ kind: "unclear" }), opts);
    expect(lost.question?.text).toBe("What was your SAT score, out of 1600?");
    const shown = await runTurn(lost.state, { type: "show" }, never, opts);
    expect(shown.question?.text).toBe("What was your SAT score, out of 1600?");
    const none = await runTurn(lost.state, { type: "chip", question: "sat", value: "not_yet" }, never, opts);
    const fix = await runTurn(none.state, { type: "chip", question: "summary", value: "fix:sat" }, never, opts);
    expect(fix.question?.chips.map((c) => c.label)).toEqual(["Yes", "Not yet"]);
  });

  it("the English test works the same way", async () => {
    const atEnglish = { ...atSat, facts };
    for (const input of [text("yes"), { type: "chip" as const, question: "english" as const, value: "yes" }]) {
      const r = await runTurn(atEnglish, input, never, opts);
      expect(r.question?.text).toBe("Which test was it, and what was your score?");
      expect(r.question?.chips.at(-1)?.label).toBe("No score yet");
    }
  });
});

describe("October to December: a Class 12 student may still wait for this year's result", () => {
  const october = { ...opts, today: "2027-10-15" };
  const facts: ChatState["facts"] = {
    birthYear: 2009, board: "Test Board", group: "ics", stage: "class_12", marks: { basis: "part1", pct: 81, grades: null, unknown: false },
    countries: ["GB"], fields: ["computer_science"], budget: "none", english: null,
  };
  const withDates: TurnDeps = {
    ...deps({}),
    getHistory: async () => [{ board: "Test Board", exam: "hssc_part2", year: 2026, student_group: "all", status: "result_out", exam_end: "2026-05-20", result_date: "2026-08-05" }],
  };
  const chip = (question: "resultMonth" | "plan" | "summary" | "budget", value: string) => ({ type: "chip" as const, question, value });

  it("asks once, with the months left and one tap for next year", async () => {
    const state: ChatState = { ...started, facts };
    const asked = await runTurn(state, { type: "show" }, withDates, october);
    expect(asked.question).toMatchObject({ id: "resultMonth", text: messages.chat.questions.lateResult });
    expect(asked.question?.chips).toEqual([
      { value: "2027-10", label: "Oct 2027" },
      { value: "2027-11", label: "Nov 2027" },
      { value: "2027-12", label: "Dec 2027" },
      { value: "2028-08", label: messages.chat.chips.nextYear(2028) },
    ]);
    const late = await runTurn(state, chip("resultMonth", "2027-11"), withDates, october);
    expect(late.question?.id).toBe("summary");
    expect(late.question?.chips.map((c) => c.label)).toContain("Result expected: result expected in November 2027");
    const next = await runTurn(state, chip("resultMonth", "2028-08"), withDates, october);
    expect(next.question?.id).toBe("summary");
    expect(next.question?.chips.map((c) => c.value)).not.toContain("fix:resultMonth");
  });

  it("leaves a finished plan alone until the student changes something", async () => {
    const state: ChatState = { ...started, facts, planned: true };
    expect((await runTurn(state, { type: "show" }, withDates, october)).question?.id).toBe("plan");
    const fixing = await runTurn({ ...state, planned: false, focus: "budget" }, chip("budget", "1_to_5_lakh"), withDates, october);
    expect(fixing.question?.id).toBe("resultMonth");
  });
});
