// What a student saved, with its dates. The saved page uses this, and so will the PDF and the calendar, so they can't disagree.
import type { CompetitionRecord } from "./chat/records";
import { byDate } from "./dates";
import type { CalendarInput } from "./ics";
import { placeRecord, uploadDate } from "./lanes";
import type { PlanRecord, SavedEstimate } from "./plan";
import type { Coverage, IsoDate } from "./types";

export type SavedKind = "scholarship" | "competition";
/** `removed`: taken off again. It is kept so that Undo works, and is never shown as saved. */
export type SavedRow = { kind: SavedKind; id: string; savedAt: string; removed: boolean };

/** In the order the lists show them. `next_cycle`: the deadline is ahead, but the student can't make it (lanes.ts). */
const STATES = ["open", "next_cycle", "varies", "unannounced", "closed", "withdrawn"] as const;
type SavedState = (typeof STATES)[number];

/** A saved item whose record is still there, as it is now. */
export type SavedRecord = {
  kind: SavedKind;
  id: string;
  state: Exclude<SavedState, "withdrawn">;
  name: string;
  /** The university or foundation, or who runs the competition. */
  by: string | null;
  country: string;
  url: string;
  /** Null when there is no real one. */
  deadline: IsoDate | null;
  /** When a competition opens, while that is ahead. */
  opens: IsoDate | null;
  /** When the contest is, in the organiser's words or as one day. */
  contestDates: string | null;
  /** What a scholarship pays for. */
  coverage: Coverage | null;
  /** What a competition costs, in the organiser's words. */
  entryFee: string | null;
};
/** `withdrawn`: an admin took the record off, so only the id is left. */
export type SavedLine = SavedRecord | { kind: SavedKind; id: string; state: "withdrawn" };

const WHAT = ["result", "deadline", "upload_by", "opens", "register", "event"] as const;
/** One line of the timetable. `known`: how the result date is known; only an announced one is official (the words are `messages.calendar.resultNote`). */
export type TimetableDate = { date: IsoDate } & ({ what: Exclude<(typeof WHAT)[number], "result">; item: SavedRecord } | { what: "result"; known: "announced" | "estimate" | "student" });

export type SavedPage = {
  scholarships: SavedLine[];
  competitions: SavedLine[];
  /** The next date first. */
  timetable: TimetableDate[];
  /** A Master's student waits for a degree, not a board result. */
  degree: boolean;
};

/** What is still open first, then by deadline. */
export function savedOrder(a: SavedLine, b: SavedLine): number {
  const key = (i: SavedLine) => (i.state === "withdrawn" ? i.id : `${i.deadline ?? ""} ${i.name} ${i.id}`);
  return STATES.indexOf(a.state) - STATES.indexOf(b.state) || byDate(key(a), key(b));
}

/** `estimate`: from the student's plan, or null for a visitor without one. */
export function savedPage({ rows, records, competitions, estimate, today }: { rows: readonly SavedRow[]; records: readonly PlanRecord[]; competitions: readonly CompetitionRecord[]; estimate: SavedEstimate | null; today: IsoDate }): SavedPage {
  const page: SavedPage = { scholarships: [], competitions: [], timetable: [], degree: estimate?.clock.hecReminder ?? false };
  const { timetable } = page;

  for (const { kind, id, removed } of rows) {
    if (removed) continue;
    if (kind === "scholarship") {
      const r = records.find((r) => r.id === id);
      if (!r) {
        page.scholarships.push({ kind, id, state: "withdrawn" });
        continue;
      }
      const deadline = r.deadline_varies ? null : r.deadline;
      const lane = estimate && placeRecord(r, { ...estimate.lanes, today }).placement;
      const state = r.deadline_varies ? "varies" : !deadline ? "unannounced" : deadline < today ? "closed" : lane === "next_cycle" ? "next_cycle" : "open";
      const item: SavedRecord = { kind, id, state, name: r.name, by: r.provider, country: r.country, url: r.official_url, deadline, opens: null, contestDates: null, coverage: r.coverage, entryFee: null };
      page.scholarships.push(item);
      if (state !== "open" || !deadline) continue;
      timetable.push({ date: deadline, what: "deadline", item });
      // the same rule as the plan's calendar (ics.ts); without a plan we can't tell, so the date is shown
      const uploadBy = lane === null || lane === "apply_now_upload_by" ? uploadDate(r.result_rule) : null;
      if (uploadBy && uploadBy >= today) timetable.push({ date: uploadBy, what: "upload_by", item });
    } else {
      const c = competitions.find((c) => c.id === id);
      if (!c) {
        page.competitions.push({ kind, id, state: "withdrawn" });
        continue;
      }
      const opens = c.openDate && c.openDate > today ? c.openDate : null;
      const item: SavedRecord = { kind, id, state: c.deadline < today ? "closed" : "open", name: c.name, by: c.runBy, country: c.country, url: c.officialUrl, deadline: c.deadline, opens, contestDates: c.contestDates, coverage: null, entryFee: c.entryFee };
      page.competitions.push(item);
      if (item.state === "closed") continue;
      if (opens) timetable.push({ date: opens, what: "opens", item });
      timetable.push({ date: c.deadline, what: "register", item });
      // only one exact day: the rest are words, and a date is never made from them
      if (c.contestDates && /^\d{4}-\d{2}-\d{2}$/.test(c.contestDates) && c.contestDates >= today) timetable.push({ date: c.contestDates, what: "event", item });
    }
  }

  const clock = estimate?.clock;
  if (clock?.resultDate && clock.resultDate >= today && page.scholarships.length + page.competitions.length > 0) {
    timetable.push({ date: clock.resultDate, what: "result", known: clock.kind === "student_estimate" ? "student" : clock.target?.method === "announced" ? "announced" : "estimate" });
  }

  page.scholarships.sort(savedOrder);
  page.competitions.sort(savedOrder);
  const name = (d: TimetableDate) => (d.what === "result" ? "" : d.item.name);
  timetable.sort((a, b) => byDate(a.date, b.date) || WHAT.indexOf(a.what) - WHAT.indexOf(b.what) || byDate(name(a), name(b)));
  return page;
}

/** The timetable cut into its months ("2027-01"), in the same order. */
export function byMonth(timetable: readonly TimetableDate[]): { month: string; dates: TimetableDate[] }[] {
  const months: { month: string; dates: TimetableDate[] }[] = [];
  for (const d of timetable) {
    const month = d.date.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, dates: [] });
    months.at(-1)!.dates.push(d);
  }
  return months;
}

type UndatedLine = SavedLine & { state: Exclude<SavedState, "open"> };
/** The timetable as the calendar file takes it (ics.ts), and the items without a date in it. Both come from the timetable, so the page and the file can't disagree. */
export function savedCalendar({ scholarships, competitions, timetable }: SavedPage): Pick<CalendarInput, "scholarships" | "competitions"> & { result: Extract<TimetableDate, { what: "result" }> | null; left: UndatedLine[] } {
  const on = (id: string, what: TimetableDate["what"]) => timetable.find((d) => d.what === what && d.what !== "result" && d.item.id === id)?.date ?? null;
  const dated = (list: SavedLine[]) => list.filter((i): i is SavedRecord => i.state === "open");
  return {
    result: timetable.find((d) => d.what === "result") ?? null,
    scholarships: dated(scholarships).map(({ id, name, url }) => {
      const uploadBy = on(id, "upload_by");
      return { id, name, deadline: on(id, "deadline"), deadline_varies: false, placement: uploadBy ? "apply_now_upload_by" : "apply_now_send_later", uploadBy, official_url: url };
    }),
    competitions: dated(competitions).map(({ id, name, url, deadline }) => ({ id, name, deadline: deadline!, official_url: url, opens: on(id, "opens"), contestDay: on(id, "event") })),
    left: [...scholarships, ...competitions].filter((i): i is UndatedLine => i.state !== "open"),
  };
}
