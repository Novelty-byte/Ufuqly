// Dates written out for chat text ("31 July 2027"). Calendar dates are UTC midnights here, so the
// written date never shifts with the reader's time zone.
import type { IsoDate } from "../types";

const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

/** `2027-07-31` → "31 July 2027". */
export const formatDate = (date: IsoDate): string => dayMonthYear.format(utc(date));

/** `2027-07` (or a full date) → "July 2027". */
export const formatMonth = (month: string): string => monthYear.format(utc(`${month.slice(0, 7)}-01`));

/** `2027-07` → "Jul 2027", for month chips. */
export const formatShortMonth = (month: string): string => shortMonthYear.format(utc(`${month.slice(0, 7)}-01`));
