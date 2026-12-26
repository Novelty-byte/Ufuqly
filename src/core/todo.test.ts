import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { placeRecord, type LaneContext } from "./lanes";
import { readiness } from "./plan";
import { TODO_KEY, todoCount, todoSteps } from "./todo";

const ID = "11111111-1111-4111-8111-111111111111";
// Class 12, result 23 September 2027: papers ready 14 October to 4 November
const ctx: LaneContext = { today: "2026-12-26", resultDate: "2027-09-23", inHand: false, firstYear: false, part1ResultDate: null, isPakistani: true, papersReadyTo: "2027-11-04" };
const list = (result_rule: string, deadline: string | null, { tests_needed = "none", varies = false, tests = {}, degree = false, ...c }: Partial<LaneContext> & { tests_needed?: string | null; varies?: boolean; tests?: Record<string, number>; degree?: boolean } = {}) => {
  const now = { ...ctx, ...c };
  const record = { id: ID, result_rule, deadline, deadline_varies: varies, tests_needed };
  return todoSteps({ record, lane: placeRecord(record, now), ctx: now, readiness: readiness(record, tests), degree }, messages);
};
const keys = (steps: { key: string }[]) => steps.map((s) => s.key.replace(`:${ID}`, ""));
const note = (steps: { key: string; note: string | null }[], key: string) => steps.find((s) => s.key.startsWith(key))?.note;

describe("the to-do list of one scholarship", () => {
  it("needs the final result: result, papers 6 weeks before the deadline, then apply", () => {
    const steps = list("final_required", "2027-12-15");
    expect(keys(steps)).toEqual(["result", "papers", "apply"]);
    expect(note(steps, "result")).toBe("Expected around 23 September 2027.");
    expect(note(steps, "papers")).toBe("Start by 3 November 2027. It takes 3 to 6 weeks.");
    expect(note(steps, "apply")).toBe("By 15 December 2027.");
  });

  it("says so when the papers are tight or too late", () => {
    expect(note(list("final_required", "2027-11-04"), "papers")).toContain("Start by 23 September 2027"); // exactly 6 weeks
    expect(note(list("final_required", "2027-11-03"), "papers")).toContain("may not be ready by 3 November 2027");
    expect(note(list("final_required", "2027-10-14"), "papers")).toContain("may not be ready by 14 October 2027"); // exactly 3 weeks
    const late = note(list("final_required", "2027-10-13"), "papers");
    expect(late).toContain("may not be ready before 14 October 2027");
    expect(late).toContain("deadline is 13 October 2027");
  });

  it("can apply before the result: the test and applying come first, the result and papers later", () => {
    const steps = list("provisional_ok", "2027-01-20", { tests_needed: "IELTS 6.5" });
    expect(keys(steps)).toEqual(["test:ielts", "apply", "result", "papers"]);
    expect(note(steps, "test")).toBe("Have your score by 20 January 2027.");
    expect(note(steps, "result")).toContain("send it later");
    expect(note(steps, "papers")).toContain("check if you can send these papers later");
  });

  it("Part I marks are enough: no result step, except for Class 11", () => {
    expect(keys(list("part1_ok", "2027-03-01"))).toEqual(["apply", "papers"]);
    const c11 = list("part1_ok", "2027-11-15", { firstYear: true, part1ResultDate: "2027-10-05", resultDate: "2028-09-23" });
    expect(keys(c11)).toEqual(["part1", "apply", "papers"]);
    expect(note(c11, "part1")).toBe("Expected around 5 October 2027.");
  });

  it("upload_by: apply now, then upload the result by its date", () => {
    const steps = list("upload_by:2027-10-10", "2027-02-20");
    expect(keys(steps)).toEqual(["apply", "result", "papers", "upload"]);
    expect(note(steps, "upload")).toBe("By 10 October 2027.");
    expect(note(steps, "papers")).toContain("10 October 2027");
  });

  it("a closed round that comes after the result: the result, the papers, then look out for its next round", () => {
    const steps = list("final_required", "2026-10-06", { lastResult: "2026-08-17" });
    expect(keys(steps)).toEqual(["result", "papers", "next"]);
    expect(note(steps, "result")).toBe("Expected around 23 September 2027.");
  });

  it("next cycle: no step has a date this round could meet, and an open round says why it is missed", () => {
    const open = list("final_required", "2027-08-06");
    expect(keys(open)).toEqual(["result", "papers", "next"]);
    expect(note(open, "result")).toContain("too late for this round (6 August 2027)");
    expect(note(open, "papers")).toBe("Start when your result comes. It takes 3 to 6 weeks.");
    expect(note(list("final_required", "2026-10-06"), "result")).toBe("Expected around 23 September 2027.");
    expect(note(list("final_required", null), "result")).toBe("Expected around 23 September 2027.");
  });

  it("the university sets the deadline: no date is made up", () => {
    const steps = list("provisional_ok", null, { varies: true, tests_needed: "IELTS 6.5" });
    expect(note(steps, "apply")).toBe(messages.plan.card.varies);
    expect(note(steps, "test")).toBeNull();
    expect(steps.at(-1)?.key).toBe(`apply:${ID}`);
  });

  it("result in hand: no result step, and the papers can start today", () => {
    const hand = { inHand: true, resultDate: null, papersReadyTo: null };
    expect(keys(list("final_required", "2027-03-01", hand))).toEqual(["papers", "apply"]);
    expect(note(list("final_required", "2027-03-01", hand), "papers")).toContain("Start by 18 January 2027");
    expect(note(list("final_required", "2027-01-20", hand), "papers")).toMatch(/^Start today.*may not be ready by 20 January 2027/);
    expect(note(list("final_required", "2027-01-05", hand), "papers")).toMatch(/^Even if you start today/);
  });

  it("no IBCC for other nationalities, HEC instead of IBCC on the Master's path", () => {
    expect(keys(list("final_required", "2027-12-15", { isPakistani: false }))).toEqual(["result", "apply"]);
    const steps = list("final_required", "2027-12-15", { degree: true });
    expect(steps.map((s) => s.title)).toEqual([messages.todo.result.degree, messages.todo.papers.hec, messages.todo.apply]);
  });

  it("only the tests still missing are listed, in the record's words", () => {
    expect(keys(list("final_required", "2027-12-15", { tests_needed: "IELTS 6.5", tests: { ielts: 7 } }))).not.toContain("test:ielts");
    expect(list("final_required", "2027-12-15", { tests_needed: "IELTS 6.5", tests: { ielts: 6 } })[0].title).toBe("Raise your score: IELTS 6.5");
    expect(list("final_required", "2027-12-15", { tests_needed: "University entrance exam" })[0]).toMatchObject({ key: `test:${ID}:other`, title: "Check the tests: University entrance exam" });
    expect(keys(list("final_required", "2027-12-15", { tests_needed: null }))).toEqual(["result", "papers", "apply"]);
  });

  it("counts only this list's ticks, and every key can be saved", () => {
    const steps = list("upload_by:2027-10-10", "2027-02-20", { tests_needed: "IELTS 6.5 or TOEFL 80; SAT" });
    expect(todoCount(steps, { result: true, papers: true, "apply:22222222-2222-4222-8222-222222222222": true })).toEqual({ done: 2, total: steps.length });
    for (const { key } of [...steps, ...list("final_required", null)]) expect(key).toMatch(TODO_KEY);
  });
});
