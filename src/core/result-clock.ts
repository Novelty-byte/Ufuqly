// Result Clock: when will the student's board result really arrive?
// Follows UFUQLY_BUILD_NOTES.md section 1 exactly: the class-stage table, the "Result Clock confidence"
// table, the "Other / my board isn't listed" month picker, and the 3–6 week IBCC paperwork range for
// Pakistani students. The Master's stage ("bachelors") shows the student's own month, as in "Master's applicants".
import { addDays, daysBetween, endOfMonth, monthOf, moveToYear, yearOf } from "./dates";
import type { BoardResultRow, Confidence, ExamCode, IsoDate, Stage, StudentGroup } from "./types";

/** Board names as stored in `board_result_history`. */
export const A_LEVEL_BOARDS = ["CAIE (Cambridge)", "Pearson Edexcel"] as const;

export function isALevelBoard(board: string | null): boolean {
  return board !== null && (A_LEVEL_BOARDS as readonly string[]).includes(board);
}

/** Board verification plus IBCC attestation: about 3 to 6 weeks. */
export const PAPERWORK_DAYS = { from: 21, to: 42 } as const;

/** Two past gaps "agree" when they are at most this many days apart. */
export const GAP_AGREEMENT_DAYS = 10;

/**
 * The year of the next result session. Most results are out by the end of September, so from October a
 * "Class 12" student belongs to the next year's session. One who still waits for a late result says so: `asksWhichYear`.
 */
export function sessionYear(today: IsoDate): number {
  return monthOf(today) >= 10 ? yearOf(today) + 1 : yearOf(today);
}

export type EstimateMethod = "announced" | "exams_and_last_date" | "latest_date_moved";

export type Estimate = {
  exam: ExamCode;
  year: number;
  resultDate: IsoDate;
  confidence: Confidence;
  method: EstimateMethod;
  /** What the estimate was built from, for the card's "how we worked this out" line. */
  basis: { examEnd?: IsoDate; gapDays?: number; gapYear?: number; otherGapDays?: number; movedFromYear?: number };
  /** The newest real result date before that year. Plans saved before 25 December 2026 don't have it. */
  lastResult?: IsoDate;
};

export type ResultClockKind =
  | "estimate" // from the board's data
  | "student_estimate" // the month the student gave ("your estimate"); no confidence level
  | "in_hand" // finished: every result rule is already met
  | "needs_month"; // no data for this board and no month given yet: ask for one

export type ResultClock = {
  kind: ResultClockKind;
  /** The date the lane rules compare. For a student's month, the last day of that month. */
  resultDate: IsoDate | null;
  confidence: Confidence | null;
  /** The board estimate (kind "estimate"). */
  target: Estimate | null;
  /** Class 11 / AS year: the Part I (AS) result in the coming session, shown as a milestone. */
  milestone: Estimate | null;
  /** kind "student_estimate": the first day of the month the student gave. */
  estimateMonth: IsoDate | null;
  papersReadyFrom: IsoDate | null;
  papersReadyTo: IsoDate | null;
  /** Finished and Pakistani: "allow 3–6 weeks for IBCC attestation if it isn't done". */
  ibccReminder: boolean;
  /** Master's stage: "Get your degree attested by HEC before applying abroad". */
  hecReminder: boolean;
  /** October to December, Class 12, and this year's result isn't out: the student may wait for it, or have just started. These are next year's dates until they say. */
  asksWhichYear?: true;
};

export type ResultClockInput = {
  /** Null when the student picked "Other / my board isn't listed". */
  board: string | null;
  stage: Stage;
  group: StudentGroup | null;
  isPakistani: boolean;
  /** First day of the month the student gave (month picker), or null. */
  expectedResultMonth: IsoDate | null;
  /** `board_result_history` rows; rows of other boards are ignored. */
  history: readonly BoardResultRow[];
  today: IsoDate;
};

/** Boards that give each group its own day: the groups whose date the "all" row holds. */
const MAIN_GROUPS: Record<string, readonly StudentGroup[]> = {
  "BIEK Karachi|hssc_part1": ["pre_engineering"],
  "BIEK Karachi|hssc_part2": ["pre_medical"],
  "BISE Hyderabad|hssc_part2": ["pre_medical"],
  "BISE Larkana|hssc_part2": ["pre_medical", "pre_engineering"],
};

export type GroupDates = {
  /** The rows that hold this student's dates, the first one with a date counts. */
  read: readonly BoardResultRow["student_group"][];
  /** Whose dates they are. Null when the board gives every group the same day. */
  groups: readonly StudentGroup[] | null;
  /** False when we have no date of the student's group, so these are other groups'. */
  own: boolean;
};

/** Whose dates a student gets. `rows` are one board's, for one exam. Another group's date only counts when theirs has none at all. */
export function groupDates(rows: readonly BoardResultRow[], group: StudentGroup | null): GroupDates {
  const has = (g: StudentGroup) => rows.some((r) => r.student_group === g && r.result_date);
  // BIEK counts Computer Science (ICS) as Science General
  const mine = group === "ics" && !has("ics") ? "general_science" : group;
  const main = (rows[0] && MAIN_GROUPS[`${rows[0].board}|${rows[0].exam}`]) ?? null;
  if (!main || (mine && main.includes(mine))) return { read: mine ? [mine, "all"] : ["all"], groups: main, own: true };
  return mine && has(mine) ? { read: [mine], groups: [mine], own: true } : { read: ["all"], groups: main, own: false };
}

type YearData = { examEnd: IsoDate | null; resultDate: IsoDate | null; announced: boolean };

/** One year's dates for this student. Another group's announced date isn't theirs, so it is never "announced". */
export function yearData(rows: readonly BoardResultRow[], year: number, { read, own }: GroupDates): YearData {
  const of = (g: BoardResultRow["student_group"]) => rows.find((r) => r.year === year && r.student_group === g);
  const row = read.map(of).find((r) => r?.result_date);
  return {
    examEnd: of("all")?.exam_end ?? of(read[0])?.exam_end ?? null,
    resultDate: row?.result_date ?? null,
    announced: own && (row?.status === "result_out" || row?.status === "date_announced"),
  };
}

function gap(d: YearData): number | null {
  return d.examEnd && d.resultDate ? daysBetween(d.examEnd, d.resultDate) : null;
}

/** The confidence table, row by row. Null when the board has no usable data for this exam. */
export function estimateResult(
  history: readonly BoardResultRow[],
  board: string,
  exam: ExamCode,
  year: number,
  group: StudentGroup | null,
): Estimate | null {
  const rows = history.filter((r) => r.board === board && r.exam === exam);
  const who = groupDates(rows, group);
  const y = yearData(rows, year, who);

  // The latest known result date, moved to this year.
  const latest = [...new Set(rows.map((r) => r.year))]
    .filter((yr) => yr < year)
    .sort((a, b) => b - a)
    .map((yr) => ({ yr, date: yearData(rows, yr, who).resultDate }))
    .find((d) => d.date !== null);
  const sameDate = latest?.date ? moveToYear(latest.date, year) : null;
  const lastResult = latest?.date ? { lastResult: latest.date } : {};

  // Row 1: the board has announced this year's official date.
  if (y.announced && y.resultDate) {
    return { exam, year, resultDate: y.resultDate, confidence: "high", method: "announced", basis: {}, ...lastResult };
  }

  // Rows 2 and 3: halfway between this year's exam end + last year's gap and the latest date. Boards move their
  // result by less than they move their exams: on 2024 to 2026 this misses by less than either date alone.
  if (y.examEnd) {
    const last = gap(yearData(rows, year - 1, who));
    const before = gap(yearData(rows, year - 2, who));
    const used = last ?? before;
    if (used !== null && sameDate) {
      const byGap = addDays(y.examEnd, used);
      const agree = last !== null && before !== null && Math.abs(last - before) <= GAP_AGREEMENT_DAYS;
      return {
        exam,
        year,
        resultDate: addDays(byGap, Math.round(daysBetween(byGap, sameDate) / 2)),
        confidence: agree ? "medium" : "low",
        method: "exams_and_last_date",
        basis: { examEnd: y.examEnd, gapDays: used, gapYear: last !== null ? year - 1 : year - 2, ...(before !== null && last !== null ? { otherGapDays: before } : {}) },
        ...lastResult,
      };
    }
  }

  // Row 4: no exam end (or no past gap to add to it): the latest date alone.
  if (latest && sameDate) {
    return { exam, year, resultDate: sameDate, confidence: "low", method: "latest_date_moved", basis: { movedFromYear: latest.yr }, ...lastResult };
  }

  // Row 5: no past data for this board.
  return null;
}

/** The date the board gave for the student's own group. */
function announcedDate(history: readonly BoardResultRow[], board: string, exam: ExamCode, group: StudentGroup | null, year: number): IsoDate | null {
  const rows = history.filter((r) => r.board === board && r.exam === exam);
  const { resultDate, announced } = yearData(rows, year, groupDates(rows, group));
  return announced ? resultDate : null;
}

function paperwork(resultDate: IsoDate, isPakistani: boolean) {
  return isPakistani
    ? { papersReadyFrom: addDays(resultDate, PAPERWORK_DAYS.from), papersReadyTo: addDays(resultDate, PAPERWORK_DAYS.to) }
    : { papersReadyFrom: null, papersReadyTo: null };
}

const EMPTY: Omit<ResultClock, "kind"> = {
  resultDate: null,
  confidence: null,
  target: null,
  milestone: null,
  estimateMonth: null,
  papersReadyFrom: null,
  papersReadyTo: null,
  ibccReminder: false,
  hecReminder: false,
};

function fromStudentMonth(month: IsoDate | null, withPaperwork: boolean, isPakistani: boolean): ResultClock {
  if (!month) return { ...EMPTY, kind: "needs_month" };
  const resultDate = endOfMonth(month);
  return {
    ...EMPTY,
    kind: "student_estimate",
    resultDate,
    estimateMonth: `${month.slice(0, 7)}-01`,
    ...(withPaperwork ? paperwork(resultDate, isPakistani) : {}),
  };
}

/** What is left of some weeks from today on; null once they are over. */
export function stillAhead(weeks: { from: IsoDate; to: IsoDate } | null, today: IsoDate): { from: IsoDate; to: IsoDate } | null {
  if (!weeks || weeks.to <= today) return null;
  return weeks.from < today ? { ...weeks, from: today } : weeks;
}

export function resultClock(input: ResultClockInput): ResultClock {
  const { board, stage, group, isPakistani, expectedResultMonth, history, today } = input;

  if (stage === "finished") return { ...EMPTY, kind: "in_hand", ibccReminder: isPakistani };

  if (stage === "bachelors") {
    // The degree's finish month; no month means the degree is finished ("Result in hand").
    // No IBCC range and no invented HEC time, only the reminder.
    const clock = expectedResultMonth ? fromStudentMonth(expectedResultMonth, false, isPakistani) : { ...EMPTY, kind: "in_hand" as const };
    return { ...clock, hecReminder: true };
  }

  if (board === null) return fromStudentMonth(expectedResultMonth, true, isPakistani);

  const aLevel = isALevelBoard(board);
  const finalExam: ExamCode = aLevel ? "al_may_june" : "hssc_part2";
  const year = sessionYear(today);
  const isFirstYear = stage === "class_11";

  // Class 11 / AS year: the final result is the year after next; the first-year result is a milestone.
  const target = estimateResult(history, board, finalExam, isFirstYear ? year + 1 : year, aLevel ? null : group);
  if (!target) return fromStudentMonth(expectedResultMonth, true, isPakistani);

  let asksWhichYear = false;
  if (stage === "class_12" && !aLevel) {
    if (expectedResultMonth && yearOf(expectedResultMonth) < year) {
      // the student waits, or waited, for a late result: they stay in that year
      const date = announcedDate(history, board, finalExam, group, yearOf(expectedResultMonth));
      const clock = fromStudentMonth(date ?? expectedResultMonth, true, isPakistani);
      return date ? { ...clock, resultDate: date, ...paperwork(date, isPakistani) } : clock;
    }
    const out = announcedDate(history, board, finalExam, group, yearOf(today));
    asksWhichYear = !expectedResultMonth && year > yearOf(today) && !(out && out <= today);
  }

  const milestone = isFirstYear ? estimateResult(history, board, aLevel ? "al_may_june" : "hssc_part1", year, aLevel ? null : group) : null;

  return {
    ...EMPTY,
    kind: "estimate",
    resultDate: target.resultDate,
    confidence: target.confidence,
    target,
    milestone,
    ...paperwork(target.resultDate, isPakistani),
    ...(asksWhichYear && { asksWhichYear }),
  };
}
