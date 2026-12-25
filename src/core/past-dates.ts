// "How sure is this date?": the days a board really gave its results in past years, and how far they moved from one
// year to the next. It only explains the Result Clock's date: the estimate and its confidence are in result-clock.ts.
import { byDate, daysBetween, moveToYear, yearOf } from "./dates";
import { estimateResult, groupDates, isALevelBoard, yearData, type GroupDates, type ResultClock } from "./result-clock";
import type { BoardResultRow, ExamCode, IsoDate, Stage, StudentGroup } from "./types";

export type PastDate = {
  /** The exam's year. */
  year: number;
  date: IsoDate;
  /** Days later than in the year `than` (below 0: earlier). Null for the first year. */
  moved: { days: number; than: number } | null;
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
} & Pick<GroupDates, "groups" | "own">;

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
    const rows = history.filter((r) => r.board === board && r.exam === exam);
    const who = groupDates(rows, group);
    const now = estimateResult(rows, board, exam, year, group);
    return { exam, shown, official: now?.method === "announced" ? now.resultDate : null, dates: pastDates(rows, year, who, today), groups: who.groups, own: who.own };
  };
  const lists = [list(exam, clock.target?.year ?? yearOf(clock.resultDate), clock.resultDate)];
  // both A Level years sit the same exam series, so one list says it all
  if (clock.milestone && clock.milestone.exam !== exam) lists.push(list(clock.milestone.exam, clock.milestone.year, clock.milestone.resultDate));
  return { board, from, lists };
}

function pastDates(rows: readonly BoardResultRow[], before: number, who: GroupDates, today: IsoDate): PastDate[] {
  const dates: PastDate[] = [];
  for (const year of [...new Set(rows.map((r) => r.year))].filter((y) => y < before).sort((a, b) => a - b)) {
    const date = yearData(rows, year, who).resultDate;
    if (!date) continue;
    const last = dates.at(-1);
    dates.push({
      year,
      date,
      moved: last ? { days: daysBetween(moveToYear(last.date, yearOf(last.date) + year - last.year), date), than: last.year } : null,
      ahead: date > today,
    });
  }
  return dates.sort((a, b) => byDate(b.date, a.date));
}

/** The smallest and largest move, in days, whichever way. Null when no two years can be compared. */
export function movedRange({ dates }: PastDates): { least: number; most: number } | null {
  const days = dates.flatMap((d) => (d.moved ? [Math.abs(d.moved.days)] : []));
  return days.length ? { least: Math.min(...days), most: Math.max(...days) } : null;
}
