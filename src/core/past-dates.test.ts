import { describe, expect, it } from "vitest";
import { howSure, movedRange, type PastDatesInput } from "./past-dates";
import { resultClock } from "./result-clock";
import type { BoardResultRow, ExamCode, IsoDate, Stage, StudentGroup } from "./types";

const TODAY = "2026-12-26";
const row = (board: string, result_date: IsoDate | null, extra: Partial<BoardResultRow> = {}): BoardResultRow => ({
  board,
  exam: "hssc_part2",
  year: Number(result_date?.slice(0, 4)),
  student_group: "all",
  status: result_date ? "result_out" : "couldnt_find",
  exam_end: null,
  result_date,
  ...extra,
});

/** The panel a new plan gets: the clock and the panel read the same rows, unless the plan is older than them. */
function panel(board: string | null, history: BoardResultRow[], student: { stage?: Stage; group?: StudentGroup | null; month?: IsoDate } = {}, saved = history) {
  const { stage = "class_12", group = "pre_medical", month = null } = student;
  const clock = resultClock({ board, stage, group, isPakistani: true, expectedResultMonth: month, history: saved, today: TODAY });
  const input: PastDatesInput = { clock, board, stage, group, history, today: TODAY };
  return howSure(input);
}
const moves = (list: { dates: { moved: { days: number } | null }[] } | undefined) => list?.dates.map((d) => d.moved?.days ?? null);

// Real dates, as stored: Punjab, the Federal Board, Quetta, Karachi and Hyderabad.
const punjab = ["2025-09-18", "2023-09-13", "2026-09-23", "2024-09-04"].map((d) => row("BISE Lahore", d));
const karachi = (group: StudentGroup | "all", ...dates: IsoDate[]) => dates.map((d) => row("BIEK Karachi", d, { student_group: group }));

describe("past dates and how far they moved", () => {
  it("lists the newest year first, each with the days since the year before it", () => {
    const lists = panel("BISE Lahore", punjab)?.lists;
    expect(lists).toHaveLength(1);
    expect(lists?.[0].dates.map((d) => d.date)).toEqual(["2026-09-23", "2025-09-18", "2024-09-04", "2023-09-13"]);
    expect(lists?.[0].dates.map((d) => d.moved)).toEqual([{ days: 5, than: 2025 }, { days: 14, than: 2024 }, { days: -9, than: 2023 }, null]);
    expect(movedRange(lists![0])).toEqual({ least: 5, most: 14 });
  });

  it("matches the plan's table: Federal Board 0, 3 and 14 days; Quetta 4, 1 and 51", () => {
    const federal = panel("FBISE", ["2023-08-23", "2024-08-23", "2025-08-26", "2026-09-09"].map((d) => row("FBISE", d)));
    expect(moves(federal?.lists[0])).toEqual([14, 3, 0, null]);
    const quetta = panel("BBISE Quetta", ["2023-09-14", "2024-09-10", "2025-09-09", "2026-07-20"].map((d) => row("BBISE Quetta", d)));
    expect(moves(quetta?.lists[0])).toEqual([-51, -1, -4, null]);
  });

  it("names the year it compares with when a year is missing, and handles a result that slipped into the next year", () => {
    const gap = panel("B", [row("B", "2026-09-10"), row("B", "2024-09-01"), row("B", null, { year: 2025 })]);
    expect(gap?.lists[0].dates.map((d) => d.moved)).toEqual([{ days: 9, than: 2024 }, null]);
    const slipped = panel("B", [row("B", "2027-01-05", { year: 2026 }), row("B", "2025-12-20")]);
    expect(slipped?.lists[0].dates[0].moved).toEqual({ days: 16, than: 2025 });
  });

  it("with only one past year there is nothing to compare", () => {
    const list = panel("AKU-EB (Aga Khan)", [row("AKU-EB (Aga Khan)", "2025-07-28"), row("AKU-EB (Aga Khan)", null, { year: 2026 })])!.lists[0];
    expect(list.dates).toHaveLength(1);
    expect(movedRange(list)).toBeNull();
  });
});

describe("groups with their own dates", () => {
  const rows = [
    ...karachi("all", "2023-10-13", "2024-09-25", "2025-08-09", "2026-07-31"),
    ...karachi("commerce", "2023-11-15", "2024-11-22", "2025-09-15", "2026-09-14"),
  ];

  it("Karachi's main row is Pre-Medical: 18, 47 and 9 days, with no other group named", () => {
    const list = panel("BIEK Karachi", rows)?.lists[0];
    expect(moves(list)).toEqual([-9, -47, -18, null]);
    expect(list).toMatchObject({ groups: ["pre_medical"], own: true });
  });

  it("another group gets its own dates", () => {
    const list = panel("BIEK Karachi", rows, { group: "commerce" })?.lists[0];
    expect(list?.dates.map((d) => d.date)).toEqual(["2026-09-14", "2025-09-15", "2024-11-22", "2023-11-15"]);
    expect(list).toMatchObject({ groups: ["commerce"], own: true });
  });

  it("a group with no dates of its own gets the main row's, and is told whose they are", () => {
    const list = panel("BIEK Karachi", rows, { group: "humanities" })?.lists[0];
    expect(moves(list)).toEqual([-9, -47, -18, null]);
    expect(list).toMatchObject({ groups: ["pre_medical"], own: false });
  });

  it("Karachi's Computer Science students get the Science General dates", () => {
    const list = panel("BIEK Karachi", [...rows, ...karachi("general_science", "2025-08-25", "2026-08-27")], { group: "ics" })?.lists[0];
    expect(list).toMatchObject({ shown: "2027-08-27", groups: ["general_science"], own: true, dates: [{ date: "2026-08-27", moved: { days: 2, than: 2025 } }, { date: "2025-08-25" }] });
  });

  it("a board that gives everyone the same day names no group", () => {
    expect(panel("BISE Lahore", punjab, { group: "ics" })?.lists[0]).toMatchObject({ groups: null, own: true });
  });

  it("never mixes two groups' dates: only the group's own year is listed, and the card's date comes from it", () => {
    const hyderabad = [row("BISE Hyderabad", "2025-08-26"), row("BISE Hyderabad", "2026-08-13"), row("BISE Hyderabad", "2025-10-10", { student_group: "pre_engineering" })];
    const list = panel("BISE Hyderabad", hyderabad, { group: "pre_engineering" })!.lists[0];
    expect(list).toMatchObject({ shown: "2027-10-10", groups: ["pre_engineering"], own: true });
    expect(list.dates.map((d) => d.date)).toEqual(["2025-10-10"]);
    expect(movedRange(list)).toBeNull();
  });
});

describe("where the date on the card comes from", () => {
  it("an official date is told from an estimate", () => {
    const official = row("BISE Lahore", "2027-09-15", { status: "date_announced" });
    expect(panel("BISE Lahore", [...punjab, official])).toMatchObject({ from: "board", lists: [{ shown: "2027-09-15", official: "2027-09-15" }] });
    expect(panel("BISE Lahore", punjab)).toMatchObject({ from: "board", lists: [{ shown: "2027-09-23", official: null }] });
  });

  it("a plan saved before the board announced still learns the official date", () => {
    const official = row("BISE Lahore", "2027-09-15", { status: "date_announced" });
    expect(panel("BISE Lahore", [...punjab, official], {}, punjab)?.lists[0]).toMatchObject({ shown: "2027-09-23", official: "2027-09-15" });
  });

  it("Class 11: the Class 12 dates for the card's date, then the Class 11 dates for the first result", () => {
    const part1 = ["2024-10-01", "2025-10-15", "2026-10-22"].map((d) => row("BISE Lahore", d, { exam: "hssc_part1" }));
    const lists = panel("BISE Lahore", [...punjab, ...part1], { stage: "class_11" })?.lists;
    expect(lists?.map((l): [ExamCode, IsoDate] => [l.exam, l.shown])).toEqual([["hssc_part2", "2028-09-23"], ["hssc_part1", "2027-10-22"]]);
    expect(moves(lists?.[1])).toEqual([7, 14, null]);
  });

  it("A Levels: one list for both years, and next summer's official date is still to come", () => {
    const board = "CAIE (Cambridge)";
    const al = { exam: "al_may_june" } as const;
    const rows = [row(board, "2025-08-12", al), row(board, "2026-08-11", al), row(board, "2027-07-28", { ...al, status: "date_announced" })];
    expect(panel(board, rows)?.lists).toMatchObject([{ official: "2027-07-28", dates: [{ date: "2026-08-11", ahead: false }, { date: "2025-08-12" }] }]);
    const first = panel(board, rows, { stage: "class_11" })?.lists;
    expect(first).toHaveLength(1);
    expect(first?.[0]).toMatchObject({ official: null, dates: [{ date: "2027-07-28", ahead: true, moved: { days: -14, than: 2026 } }, { date: "2026-08-11", ahead: false }, {}] });
  });

  it("the student's own month: no past dates, or a board that isn't listed", () => {
    expect(panel("BISE Turbat", [row("BISE Turbat", null, { year: 2026 })], { month: "2027-08-01" })).toMatchObject({ from: "student", lists: [{ shown: "2027-08-31", official: null, dates: [] }] });
    expect(panel(null, [], { month: "2027-08-01" })).toEqual({ board: null, from: "student", lists: [] });
  });

  it("no panel with the result in hand, for a Master's applicant, or before there is a date", () => {
    expect(panel("BISE Lahore", punjab, { stage: "finished" })).toBeNull();
    expect(panel("BISE Lahore", punjab, { stage: "bachelors", month: "2027-06-01" })).toBeNull();
    expect(panel(null, [])).toBeNull();
  });
});
