// Dates written out for chat text ("31 July 2027"). Written by hand and not with Intl.DateTimeFormat: making its
// formatters held up a slow phone for about 0.1 s at the start of every page.
import type { IsoDate } from "../types";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** `2027-07-31` → "31 July 2027". */
export const formatDate = (date: IsoDate): string => `${Number(date.slice(8, 10))} ${formatMonth(date)}`;

/** `2027-07` (or a full date) → "July 2027". */
export const formatMonth = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** `2027-07` → "Jul 2027", for month chips. British English shortens September to "Sept". */
export const formatShortMonth = (month: string): string => formatMonth(month).replace(/^(Sept|...)\S*/, "$1");
