import { describe, expect, it } from "vitest";
import { estimateResult, resultClock, sessionYear, type ResultClockInput } from "./result-clock";
import type { BoardResultRow } from "./types";

// Test fixtures only: a made-up board, not real data.
const B = "Test Board";
function row(year: number, exam_end: string | null, result_date: string | null, extra: Partial<BoardResultRow> = {}): BoardResultRow {
  return { board: B, exam: "hssc_part2", year, student_group: "all", status: result_date ? "result_out" : "not_announced", exam_end, result_date, ...extra };
}

const base: ResultClockInput = { board: B, stage: "class_12", group: null, isPakistani: true, expectedResultMonth: null, history: [], today: "2026-12-22" };

describe("sessionYear", () => {
  it("is this year until September and next year from October", () => {
    expect(sessionYear("2026-12-22")).toBe(2027);
    expect(sessionYear("2027-03-01")).toBe(2027);
    expect(sessionYear("2027-09-30")).toBe(2027);
    expect(sessionYear("2027-10-01")).toBe(2028);
  });
});

describe("Result Clock confidence table", () => {
  it("row 1: an announced official date is used as is, with high confidence", () => {
    const history = [row(2027, "2027-05-20", "2027-07-28", { status: "date_announced" }), row(2026, "2026-05-20", "2026-07-31")];
    const e = estimateResult(history, B, "hssc_part2", 2027, null);
    expect(e).toMatchObject({ resultDate: "2027-07-28", confidence: "high", method: "announced" });
  });

  it("row 2: exam end + last year's gap, medium when the last two gaps are within 10 days", () => {
    // 2026 gap 72 days, 2025 gap 66 days: 6 days apart.
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, "2025-05-22", "2025-07-27")];
    const e = estimateResult(history, B, "hssc_part2", 2027, null);
    expect(e).toMatchObject({ resultDate: "2027-07-29", confidence: "medium", method: "exam_end_plus_gap" });
    expect(e?.basis).toMatchObject({ examEnd: "2027-05-18", gapDays: 72, gapYear: 2026, otherGapDays: 66 });
  });

  it("row 3: low when only one past gap is known", () => {
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, null, "2025-07-27")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({ resultDate: "2027-07-29", confidence: "low" });
  });

  it("row 3: low when the two gaps differ by more than 10 days", () => {
    // 2026 gap 72 days, 2025 gap 120 days.
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, "2025-05-22", "2025-09-19")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({ resultDate: "2027-07-29", confidence: "low" });
  });

  it("row 4: no exam end for the year: the latest known result date moved to that year, low", () => {
    const history = [row(2026, "2026-05-20", "2026-09-23"), row(2025, "2025-05-22", "2025-09-10")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({
      resultDate: "2027-09-23",
      confidence: "low",
      method: "latest_date_moved",
      basis: { movedFromYear: 2026 },
    });
  });

  it("row 5: no past data for the board: the student's month, with no confidence level", () => {
    const empty = [row(2026, null, null), row(2025, null, null)];
    const clock = resultClock({ ...base, history: empty, expectedResultMonth: "2027-08-01" });
    expect(clock).toMatchObject({ kind: "student_estimate", estimateMonth: "2027-08-01", resultDate: "2027-08-31", confidence: null });
    expect(resultClock({ ...base, history: empty }).kind).toBe("needs_month");
  });

  it("uses the group's own result date when the board has one", () => {
    const history = [
      row(2026, "2026-05-20", "2026-08-20"),
      row(2026, "2026-05-20", "2026-07-31", { student_group: "pre_medical" }),
    ];
    expect(estimateResult(history, B, "hssc_part2", 2027, "pre_medical")?.resultDate).toBe("2027-07-31");
    expect(estimateResult(history, B, "hssc_part2", 2027, "ics")?.resultDate).toBe("2027-08-20");
  });
});

describe("class stages and paperwork", () => {
  const history = [row(2026, "2026-05-20", "2026-07-31"), row(2026, "2026-04-10", "2026-10-05", { exam: "hssc_part1" })];

  it("Class 12: Part II this session, plus the 3–6 week IBCC range for a Pakistani student", () => {
    const clock = resultClock({ ...base, history });
    expect(clock).toMatchObject({ kind: "estimate", resultDate: "2027-07-31", confidence: "low", papersReadyFrom: "2027-08-21", papersReadyTo: "2027-09-11" });
    expect(clock.target).toMatchObject({ exam: "hssc_part2", year: 2027 });
  });

  it("Class 11: Part II in the year after next (always low), Part I as a milestone", () => {
    const clock = resultClock({ ...base, stage: "class_11", history });
    expect(clock.target).toMatchObject({ exam: "hssc_part2", year: 2028, resultDate: "2028-07-31", confidence: "low" });
    expect(clock.milestone).toMatchObject({ exam: "hssc_part1", year: 2027, resultDate: "2027-10-05" });
  });

  it("Finished Class 12: result in hand, with the IBCC reminder for Pakistani students", () => {
    expect(resultClock({ ...base, stage: "finished", history })).toMatchObject({ kind: "in_hand", resultDate: null, ibccReminder: true });
    expect(resultClock({ ...base, stage: "finished", isPakistani: false, history }).ibccReminder).toBe(false);
  });

  it("no IBCC range for a student who isn't Pakistani", () => {
    expect(resultClock({ ...base, isPakistani: false, history })).toMatchObject({ papersReadyFrom: null, papersReadyTo: null });
  });

  it("'Other' board: the student's month, plus the IBCC range only if Pakistani", () => {
    expect(resultClock({ ...base, board: null, expectedResultMonth: "2027-08-01" })).toMatchObject({ kind: "student_estimate", papersReadyTo: "2027-10-12" });
    expect(resultClock({ ...base, board: null, isPakistani: false, expectedResultMonth: "2027-08-01" }).papersReadyTo).toBeNull();
  });

  it("A-levels use the board's May/June series and ignore the FSc group", () => {
    const al: BoardResultRow[] = [
      { board: "CAIE (Cambridge)", exam: "al_may_june", year: 2027, student_group: "all", status: "not_announced", exam_end: "2027-06-15", result_date: null },
      { board: "CAIE (Cambridge)", exam: "al_may_june", year: 2026, student_group: "all", status: "result_out", exam_end: "2026-06-16", result_date: "2026-08-11" },
    ];
    const clock = resultClock({ ...base, board: "CAIE (Cambridge)", group: "pre_medical", history: al });
    expect(clock.target).toMatchObject({ exam: "al_may_june", year: 2027, resultDate: "2027-08-10", method: "exam_end_plus_gap" });
  });

  it("Master's stage: the degree's month as 'your estimate', no IBCC range, HEC reminder", () => {
    expect(resultClock({ ...base, stage: "bachelors", expectedResultMonth: "2027-06-01" })).toMatchObject({
      kind: "student_estimate",
      resultDate: "2027-06-30",
      papersReadyTo: null,
      hecReminder: true,
    });
    expect(resultClock({ ...base, stage: "bachelors" })).toMatchObject({ kind: "in_hand", hecReminder: true });
  });
});
