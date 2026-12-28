import { describe, expect, it, vi } from "vitest";
import type { BoardResultRow } from "@/core/types";
import { ingestProfile, type IngestDeps } from "./ingest";

const boards = [{ name: "Test Board", region: "Federal" }];
const opts = { boards, today: "2026-12-22" };
const history: BoardResultRow[] = [
  { board: "Test Board", exam: "hssc_part2", year: 2026, student_group: "all", status: "result_out", exam_end: "2026-05-20", result_date: "2026-08-05" },
];
const facts = {
  birthYear: 2008,
  board: "Test Board",
  group: "ics",
  stage: "class_12",
  marks: { basis: "part1", pct: 81, grades: null, unknown: false },
  countries: ["GB"],
  fields: ["computer_science"],
  budget: "none",
  english: null,
};
const setup = (over: Partial<IngestDeps> = {}) => {
  const save = vi.fn(async () => {});
  return { save, deps: { userId: "user-1", getHistory: async () => history, save, ...over } satisfies IngestDeps };
};

describe("ingest-profile", () => {
  it("saves a finished chat under the signed-in student's id", async () => {
    const { save, deps } = setup();
    expect(await ingestProfile({ facts }, deps, opts)).toEqual({ status: 200, body: { id: "user-1" } });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: "user-1", board: "Test Board", marks_pct: 81, countries: ["UK"], budget_pkr: 0 }));
  });

  it("keeps the month a student gave: for a board without dates, and for a result that is late this year", async () => {
    const { save, deps } = setup();
    await ingestProfile({ facts: { ...facts, resultMonth: "2027-08" } }, { ...deps, getHistory: async () => [] }, opts);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ expected_result_month: "2027-08-01" }));
    const october = { ...opts, today: "2027-10-15" };
    expect((await ingestProfile({ facts }, deps, october)).status).toBe(409); // this year's or next year's?
    await ingestProfile({ facts: { ...facts, resultMonth: "2027-11" } }, deps, october);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ expected_result_month: "2027-11-01" }));
    await ingestProfile({ facts: { ...facts, resultMonth: "2028-08" } }, deps, october);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ expected_result_month: null }));
  });

  it("ignores an id or an email sent by the browser", async () => {
    const { save, deps } = setup();
    await ingestProfile({ id: "someone-else", facts: { ...facts, id: "someone-else", email: "a@b.c" } }, deps, opts);
    const saved = (save.mock.calls as unknown[][])[0][0] as Record<string, unknown>;
    expect(saved.id).toBe("user-1");
    expect(saved).not.toHaveProperty("email");
  });

  it("refuses without a session, a bad body, and facts that are missing or tampered with", async () => {
    const signedOut = setup({ userId: null });
    expect((await ingestProfile({ facts }, signedOut.deps, opts)).status).toBe(401);
    const { save, deps } = setup();
    expect((await ingestProfile({}, deps, opts)).status).toBe(400);
    expect((await ingestProfile({ facts: { ...facts, budget: undefined } }, deps, opts)).status).toBe(409);
    expect((await ingestProfile({ facts: { ...facts, marks: { ...facts.marks, pct: 140 } } }, deps, opts)).status).toBe(409);
    expect((await ingestProfile({ facts: { ...facts, board: "Made-up Board" } }, deps, opts)).status).toBe(409);
    // the board has no dates, so the month question is still open
    expect((await ingestProfile({ facts }, { ...deps, getHistory: async () => [] }, opts)).status).toBe(409);
    expect(save).not.toHaveBeenCalled();
    expect(signedOut.save).not.toHaveBeenCalled();
  });
});
