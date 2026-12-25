// "How sure is this date?": the days a board really gave its results in past years, and how far they moved from one
// year to the next. It only explains the Result Clock's date: the estimate and its confidence are in result-clock.ts.
import { byDate, daysBetween, moveToYear, yearOf } from "./dates";
import { estimateResult, isALevelBoard, type ResultClock } from "./result-clock";
import type { BoardResultRow, ExamCode, IsoDate, Stage, StudentGroup } from "./types";

/** Where groups get their results on different days: the groups whose date the "all" row holds. */
const MAIN_GROUPS: Record<string, readonly StudentGroup[]> = {
  "BIEK Karachi|hssc_part1": ["pre_engineering"],
  "BIEK Karachi|hssc_part2": ["pre_medical"],
  "BISE Hyderabad|hssc_part2": ["pre_medical"],
  "BISE Larkana|hssc_part2": ["pre_medical", "pre_engineering"],
};

export type PastDate = {
  /** The exam's year. */
  year: number;
  date: IsoDate;
  /** Days later than in the year `than` (below 0: earlier). Null for the first year, and after another group's date. */
  moved: { days: number; than: number } | null;
  /** Set when we only have the date of these groups, and the student is in another. */
  otherGroups: readonly StudentGroup[] | null;
  /** Announced, but not here yet. */
  ahead: boolean;
};

export type PastDates = {
  exam: ExamCode;
  /** The date on the card, for this exam. */
  shown: IsoDate;
  /** The board's official date for the same result, as it is now. A saved plan can still show an older estimate. */
  official: IsoDate | null;
  /** Newest first. */
  dates: PastDate[];
};

export type HowSure = {
  board: string | null;
  /** Whether the card's date comes from the board's dates or is the month the student gave. */
  from: "board" | "student";
  /** The final result, then the first-year one for a student in Class 11. Empty when the board isn't on our list. */
  lists: PastDates[];
};

export type PastDatesInput = {
  /** As saved with the plan. */
  clock: ResultClock;
  board: string | null;
  stage: Stage;
  group: StudentGroup | null;
  /** The board's rows as they are now. */
  history: readonly BoardResultRow[];
  today: IsoDate;
};

/** Null where the card shows no board result: it is in hand, or the date is the end of a degree. */
export function howSure({ clock, board, stage, group, history, today }: PastDatesInput): HowSure | null {
  if (stage === "bachelors" || !clock.resultDate) return null;
  const from = clock.kind === "student_estimate" ? "student" : "board";
  if (board === null) return { board, from, lists: [] };

  const exam: ExamCode = isALevelBoard(board) ? "al_may_june" : "hssc_part2";
  const list = (exam: ExamCode, year: number, shown: IsoDate): PastDates => {
    const now = estimateResult(history, board, exam, year, group);
    return { exam, shown, official: now?.method === "announced" ? now.resultDate : null, dates: pastDates(history, board, exam, year, group, today) };
  };
  const lists = [list(exam, clock.target?.year ?? yearOf(clock.resultDate), clock.resultDate)];
  // both A Level years sit the same exam series, so one list says it all
  if (clock.milestone && clock.milestone.exam !== exam) lists.push(list(clock.milestone.exam, clock.milestone.year, clock.milestone.resultDate));
  return { board, from, lists };
}

function pastDates(history: readonly BoardResultRow[], board: string, exam: ExamCode, before: number, group: StudentGroup | null, today: IsoDate): PastDate[] {
  const rows = history.filter((r) => r.board === board && r.exam === exam && r.year < before && r.result_date);
  const main = MAIN_GROUPS[`${board}|${exam}`];
  const dates: PastDate[] = [];
  for (const year of [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b)) {
    const own = rows.find((r) => r.year === year && r.student_group === group);
    const row = own ?? rows.find((r) => r.year === year && r.student_group === "all");
    if (!row?.result_date) continue;
    const otherGroups = own || !main || (group && main.includes(group)) ? null : main;
    const last = dates.at(-1);
    const same = last && !last.otherGroups === !otherGroups;
    dates.push({
      year,
      date: row.result_date,
      moved: same ? { days: daysBetween(moveToYear(last.date, yearOf(last.date) + year - last.year), row.result_date), than: last.year } : null,
      otherGroups,
      ahead: row.result_date > today,
    });
  }
  return dates.sort((a, b) => byDate(b.date, a.date));
}

/** The smallest and largest move, in days, whichever way. Null when no two years can be compared. */
export function movedRange({ dates }: PastDates): { least: number; most: number } | null {
  const days = dates.flatMap((d) => (d.moved ? [Math.abs(d.moved.days)] : []));
  return days.length ? { least: Math.min(...days), most: Math.max(...days) } : null;
}
