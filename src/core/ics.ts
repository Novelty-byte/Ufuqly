// Extra 4: calendar export (.ics) of the student's plan (UFUQLY_BUILD_NOTES.md section 1, "Extras").
// Includes the Result Clock date, every deadline in the apply lanes, upload-by dates and the student's
// competition deadlines, each deadline with alerts 30, 7 and 1 days before. Leaves out
// `deadline_varies` records (no date to give), Next cycle records and anything already past.
// Follows RFC 5545: CRLF line ends, lines folded at 75 octets, text escaped.
import { addDays } from "./dates";
import { APPLY_LANES, type Placement } from "./lanes";
import type { IsoDate } from "./types";

export const ALERT_DAYS = [30, 7, 1] as const;

export type CalendarLabels = {
  name: string;
  result: string;
  deadline: (name: string) => string;
  uploadBy: (name: string) => string;
  competition: (name: string) => string;
  opens: (name: string) => string;
  contest: (name: string) => string;
  reminder: (title: string, days: number) => string;
};

export type CalendarInput = {
  today: IsoDate;
  /** For DTSTAMP. */
  now: Date;
  labels: CalendarLabels;
  /** The Result Clock date, when there is one, with a note saying what kind of date it is. */
  result: { date: IsoDate; note: string } | null;
  scholarships: readonly {
    id: string;
    name: string;
    deadline: IsoDate | null;
    deadline_varies: boolean;
    placement: Placement;
    uploadBy: IsoDate | null;
    official_url: string | null;
  }[];
  competitions: readonly { id: string; name: string; deadline: IsoDate; official_url: string | null; /** When registration opens. */ opens?: IsoDate | null; /** The contest itself, when it is one exact day. */ contestDay?: IsoDate | null }[];
};

export type CalendarEvent = {
  uid: string;
  date: IsoDate;
  title: string;
  description?: string;
  url?: string | null;
  alerts: boolean;
  /** The record it is a deadline of; the result date has none. */
  item?: { kind: "scholarship" | "competition"; id: string };
};

export function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const icsDate = (d: IsoDate) => d.replace(/-/g, "");
const icsStamp = (now: Date) => now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function eventLines(e: CalendarEvent, stamp: string, labels: CalendarLabels): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.uid}@ufuqly`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
    `DTEND;VALUE=DATE:${icsDate(addDays(e.date, 1))}`,
    `SUMMARY:${escapeText(e.title)}`,
  ];
  if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  if (e.alerts) {
    for (const days of ALERT_DAYS) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-P${days}D`, `DESCRIPTION:${escapeText(labels.reminder(e.title, days))}`, "END:VALARM");
    }
  }
  lines.push("END:VEVENT");
  return lines;
}

/** The events the calendar will hold, in date order. */
export function calendarEvents(input: Omit<CalendarInput, "now">): CalendarEvent[] {
  const { today, labels } = input;
  const upcoming = (d: IsoDate | null | undefined): d is IsoDate => Boolean(d) && d! >= today;
  const events: CalendarEvent[] = [];

  if (input.result && upcoming(input.result.date)) {
    events.push({ uid: "result", date: input.result.date, title: labels.result, description: input.result.note, alerts: false });
  }
  for (const s of input.scholarships) {
    if (s.deadline_varies || !(APPLY_LANES as readonly string[]).includes(s.placement)) continue;
    if (upcoming(s.deadline)) {
      events.push({ uid: `scholarship-${s.id}`, date: s.deadline, title: labels.deadline(s.name), url: s.official_url, alerts: true, item: { kind: "scholarship", id: s.id } });
    }
    if (s.placement === "apply_now_upload_by" && upcoming(s.uploadBy)) {
      events.push({ uid: `upload-${s.id}`, date: s.uploadBy, title: labels.uploadBy(s.name), url: s.official_url, alerts: true, item: { kind: "scholarship", id: s.id } });
    }
  }
  for (const c of input.competitions) {
    if (upcoming(c.deadline)) {
      events.push({ uid: `competition-${c.id}`, date: c.deadline, title: labels.competition(c.name), url: c.official_url, alerts: true, item: { kind: "competition", id: c.id } });
    }
    if (upcoming(c.opens)) events.push({ uid: `opens-${c.id}`, date: c.opens, title: labels.opens(c.name), url: c.official_url, alerts: false, item: { kind: "competition", id: c.id } });
    if (upcoming(c.contestDay)) events.push({ uid: `contest-${c.id}`, date: c.contestDay, title: labels.contest(c.name), url: c.official_url, alerts: true, item: { kind: "competition", id: c.id } });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title) || a.uid.localeCompare(b.uid));
}

/** What the student ticked or unticked, by "result" or a record's id. The rest follows the plan: what it shows is in, what is only offered is out. */
export type CalendarChoices = Readonly<Record<string, boolean>>;
export const isPicked = (choices: CalendarChoices, offered: readonly { id: string }[]) => (key: string): boolean => choices[key] ?? !offered.some((o) => o.id === key);

/** The calendar with only what the student chose: "result", or the id of a scholarship or competition. */
export function pickCalendar<T extends Omit<CalendarInput, "now">>(input: T, picked: (key: string) => boolean): T {
  return { ...input, result: picked("result") ? input.result : null, scholarships: input.scholarships.filter((s) => picked(s.id)), competitions: input.competitions.filter((c) => picked(c.id)) };
}

export function buildIcs(input: CalendarInput): string {
  const stamp = icsStamp(input.now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ufuqly//Funded Path//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(input.labels.name)}`,
    ...calendarEvents(input).flatMap((e) => eventLines(e, stamp, input.labels)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
