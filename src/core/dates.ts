// Calendar-date helpers. Dates are `YYYY-MM-DD` strings with no time or zone, so the same code
// gives the same answer on a phone in Karachi and on a server in UTC.
import type { IsoDate } from "./types";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcMs(date: IsoDate): number {
  const m = ISO_DATE.exec(date);
  if (!m) throw new Error(`not a YYYY-MM-DD date: ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Today's date in Pakistan, which is UTC+5 all year. */
export function karachiToday(now: Date = new Date()): IsoDate {
  return fromUtcMs(now.getTime() + 5 * HOUR_MS);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Sorts ISO dates, earliest first. (`localeCompare` loads the browser's sorting rules, which is slow on a phone.) */
export const byDate = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Two weeks or less: the days left stand out. */
export const closesSoon = (today: IsoDate, deadline: IsoDate): boolean => daysBetween(today, deadline) <= 14;

export function yearOf(date: IsoDate): number {
  return Number(date.slice(0, 4));
}

export function monthOf(date: IsoDate): number {
  return Number(date.slice(5, 7));
}

/** The same day and month in another year; 29 Feb becomes 28 Feb in a year without it. */
export function moveToYear(date: IsoDate, year: number): IsoDate {
  const month = monthOf(date);
  const day = Number(date.slice(8, 10));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return fromUtcMs(Date.UTC(year, month - 1, Math.min(day, lastDay)));
}

/** The last day of the month that `date` falls in. */
export function endOfMonth(date: IsoDate): IsoDate {
  return fromUtcMs(Date.UTC(yearOf(date), monthOf(date), 0));
}
