import { describe, expect, it } from "vitest";
import { estimateResult, resultClock, sessionYear, stillAhead, type ResultClockInput } from "./result-clock";
import type { BoardResultRow, IsoDate } from "./types";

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

  it("row 2: halfway between exam end + last year's gap and last year's date, medium when the last two gaps are within 10 days", () => {
    // 2026 gap 72 days (29 Jul 2027), 2025 gap 66 days: 6 days apart. Last year's date is 31 Jul.
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, "2025-05-22", "2025-07-27")];
    const e = estimateResult(history, B, "hssc_part2", 2027, null);
    expect(e).toMatchObject({ resultDate: "2027-07-30", confidence: "medium", method: "exams_and_last_date" });
    expect(e?.basis).toMatchObject({ examEnd: "2027-05-18", gapDays: 72, gapYear: 2026, otherGapDays: 66 });
  });

  it("row 3: low when only one past gap is known", () => {
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, null, "2025-07-27")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({ resultDate: "2027-07-30", confidence: "low" });
  });

  it("row 3: low when the two gaps differ by more than 10 days", () => {
    // 2026 gap 72 days, 2025 gap 120 days.
    const history = [row(2027, "2027-05-18", null), row(2026, "2026-05-20", "2026-07-31"), row(2025, "2025-05-22", "2025-09-19")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({ resultDate: "2027-07-30", confidence: "low" });
  });

  it("exams much later than last year move the result only half as far", () => {
    // Exams end 24 days later: 24 Sep by the gap alone, 31 Aug by last year's date alone.
    const history = [row(2027, "2027-06-23", null), row(2026, "2026-05-30", "2026-08-31")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)?.resultDate).toBe("2027-09-12");
  });

  it("uses an older gap when last year has no exam end, but always the latest date", () => {
    // 2025's gap of 72 days gives 1 Aug; 2026's date is 20 Sep.
    const history = [row(2027, "2027-05-21", null), row(2026, null, "2026-09-20"), row(2025, "2025-05-21", "2025-08-01")];
    expect(estimateResult(history, B, "hssc_part2", 2027, null)).toMatchObject({ resultDate: "2027-08-26", basis: { gapYear: 2025 } });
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

describe("boards that give each group its own day", () => {
  const karachi = (year: number, result_date: IsoDate, student_group: BoardResultRow["student_group"] = "all", extra: Partial<BoardResultRow> = {}) =>
    row(year, null, result_date, { board: "BIEK Karachi", student_group, ...extra });
  const clock = (group: ResultClockInput["group"], history: BoardResultRow[], more: Partial<ResultClockInput> = {}) => resultClock({ ...base, board: history[0].board, group, history, ...more });

  it("Karachi: every group gets its own date, and Computer Science (ICS) gets Science General's", () => {
    const rows = [karachi(2026, "2026-07-31"), karachi(2026, "2026-08-17", "pre_engineering"), karachi(2026, "2026-08-27", "general_science"), karachi(2026, "2026-09-14", "commerce"), karachi(2026, "2026-08-07", "humanities")];
    const dates = { pre_medical: "2027-07-31", pre_engineering: "2027-08-17", ics: "2027-08-27", general_science: "2027-08-27", commerce: "2027-09-14", humanities: "2027-08-07" } as const;
    for (const [group, date] of Object.entries(dates)) expect(clock(group as keyof typeof dates, rows).resultDate, group).toBe(date);
  });

  it("a board with its own ICS date keeps it", () => {
    expect(clock("ics", [karachi(2026, "2026-08-27", "general_science"), karachi(2026, "2026-08-30", "ics")]).resultDate).toBe("2027-08-30");
  });

  it("an older date of the student's own group beats a newer one of another group", () => {
    const rows = [row(2026, null, "2026-08-13", { board: "BISE Hyderabad" }), row(2025, null, "2025-08-26", { board: "BISE Hyderabad" }), row(2025, null, "2025-10-10", { board: "BISE Hyderabad", student_group: "pre_engineering" })];
    expect(clock("pre_engineering", rows).target).toMatchObject({ resultDate: "2027-10-10", basis: { movedFromYear: 2025 } });
    expect(clock("pre_medical", rows).resultDate).toBe("2027-08-13");
    expect(clock("commerce", rows).resultDate).toBe("2027-08-13"); // no Commerce date at all: the main one is all there is
  });

  it("another group's announced date is never this student's official date", () => {
    const rows = [karachi(2026, "2026-07-31"), karachi(2026, "2026-09-14", "commerce"), karachi(2027, "2027-07-29", "all", { status: "result_out" })];
    expect(clock("pre_medical", rows)).toMatchObject({ resultDate: "2027-07-29", confidence: "high" });
    expect(clock("commerce", rows)).toMatchObject({ resultDate: "2027-09-14", confidence: "low" });
    expect(clock("humanities", rows)).toMatchObject({ resultDate: "2027-07-31", confidence: "low" });
  });
});

describe("October to December: this year's late result, or next year's", () => {
  const october = "2027-10-15";
  const history = [row(2026, "2026-05-20", "2026-08-05"), row(2025, "2025-05-20", "2025-10-27")];
  const clock = (extra: Partial<ResultClockInput> = {}) => resultClock({ ...base, history, today: october, ...extra });

  it("asks a Class 12 student which one, and works with next year's until they say", () => {
    expect(clock()).toMatchObject({ kind: "estimate", asksWhichYear: true, target: { year: 2028 } });
  });

  it("a month of this year is the late result; one of next year is the board's estimate for it", () => {
    expect(clock({ expectedResultMonth: "2027-11-01" })).toMatchObject({ kind: "student_estimate", resultDate: "2027-11-30", papersReadyFrom: "2027-12-21" });
    const next = clock({ expectedResultMonth: "2028-08-01" });
    expect(next).toMatchObject({ kind: "estimate", resultDate: "2028-08-05" });
    expect(next.asksWhichYear).toBeUndefined();
  });

  it("keeps a student who waits for a late result in that year, also once it is out", () => {
    const said = { expectedResultMonth: "2027-11-01" };
    const dated = (status: "date_announced" | "result_out") => [...history, row(2027, "2027-05-20", "2027-11-22", { status })];
    expect(clock({ ...said, today: "2027-11-10", history: dated("date_announced") })).toMatchObject({ kind: "student_estimate", resultDate: "2027-11-22" });
    for (const today of ["2027-11-25", "2028-01-05"]) expect(clock({ ...said, today, history: dated("result_out") }), today).toMatchObject({ kind: "student_estimate", resultDate: "2027-11-22" });
    expect(clock({ ...said, today: "2027-12-05" })).toMatchObject({ kind: "student_estimate", resultDate: "2027-11-30" });
  });

  it("doesn't ask once this year's result is out, before October, or anyone but Class 12 of a board", () => {
    const out = [...history, row(2027, "2027-05-20", "2027-10-10")];
    for (const extra of [{ history: out }, { today: "2027-09-30" }, { stage: "class_11" as const }, { stage: "finished" as const }]) expect(clock(extra).asksWhichYear, JSON.stringify(extra)).toBeUndefined();
    expect(clock({ history: [...history, row(2027, "2027-05-20", "2027-11-22", { status: "date_announced" })] }).asksWhichYear).toBe(true);
  });

  it("another group's result isn't this student's: Karachi's Commerce comes months after the first one", () => {
    const karachi = [2026, 2027].map((year) => ({ ...row(year, null, `${year}-07-31`), board: "BIEK Karachi" }));
    const of = (group: ResultClockInput["group"]) => clock({ board: "BIEK Karachi", history: karachi, group }).asksWhichYear;
    expect([of("pre_medical"), of("commerce")]).toEqual([undefined, true]);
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
    expect(clock.target).toMatchObject({ exam: "al_may_june", year: 2027, resultDate: "2027-08-11", method: "exams_and_last_date" });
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

describe("what is left of the paperwork weeks", () => {
  const papers = { from: "2027-08-26", to: "2027-09-16" };
  it("all of them before they start, the rest once they have, nothing afterwards", () => {
    expect(stillAhead(papers, "2027-08-01")).toEqual(papers);
    expect(stillAhead(papers, "2027-09-01")).toEqual({ from: "2027-09-01", to: "2027-09-16" });
    for (const today of ["2027-09-16", "2027-11-02"]) expect(stillAhead(papers, today), today).toBeNull();
    expect(stillAhead(null, "2027-08-01")).toBeNull();
  });
});
