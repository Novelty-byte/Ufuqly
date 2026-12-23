// /compete: contests for the student's class first, with tier filters, a page at a time
// (UFUQLY_BUILD_NOTES.md section 1), and the NSTC route to the olympiads.
import type { Messages } from "@/messages/en";
import { formatDate } from "./chat/format";
import type { CompetitionRecord } from "./chat/records";
import type { IsoDate, Stage } from "./types";

export const TIERS = ["S", "A", "B", "C"] as const;
export type Tier = (typeof TIERS)[number];
export const CLASSES = [9, 10, 11, 12] as const;
export type SchoolClass = (typeof CLASSES)[number];
export const PAGE_SIZE = 8;

/** The chat asks for the class; a student who has finished picks one here, or sees every contest. */
export const classOf = (stage: Stage | null | undefined): SchoolClass | null => (stage === "class_11" ? 11 : stage === "class_12" ? 12 : null);

/** Some contest dates are one day ("2026-02-15"), others are words. */
export const dateText = (dates: string | null): string => (dates && /^\d{4}-\d{2}-\d{2}$/.test(dates) ? formatDate(dates) : (dates ?? ""));

/** "Class 9-11, up to age 19", without an age the text already gives ("Ages 13-18"). */
export const whoText = ({ classes, maxAge }: Pick<CompetitionRecord, "classes" | "maxAge">, messages: Messages): string =>
  [classes, maxAge && !classes?.includes(String(maxAge)) && messages.compete.card.maxAge(maxAge)].filter(Boolean).join(", ");

/** `other`: for other classes. The other two are for the student's class, still open or closed for this round. */
export type CompetitionGroup = "open" | "closed" | "other";
export type CompetitionItem = CompetitionRecord & { group: CompetitionGroup };
export type CompetitionPage = { items: CompetitionItem[]; total: number; more: boolean };

/** Text that names classes decides by them ("Class 9-12"); ages, "All" and "Pre-college" all include Class 9 to 12. */
export function forClass(classes: string | null, schoolClass: SchoolClass): boolean {
  const range = /\bclass(?:es)? (\d+)\s*(?:-|–|to)\s*(\d+)/i.exec(classes ?? "");
  return range ? schoolClass >= Number(range[1]) && schoolClass <= Number(range[2]) : classes !== null;
}

export function competitionPage(all: readonly CompetitionRecord[], filter: { tier: Tier | null; schoolClass: SchoolClass | null; page: number }, today: IsoDate): CompetitionPage {
  const { tier, schoolClass, page } = filter;
  const order: CompetitionGroup[] = ["open", "closed", "other"];
  const groupOf = (c: CompetitionRecord): CompetitionGroup => (schoolClass && !forClass(c.classes, schoolClass) ? "other" : c.deadline >= today ? "open" : "closed");
  const rank = (t: string) => (TIERS as readonly string[]).indexOf(t);
  const items = all
    .filter((c) => tier === null || c.tier === tier)
    .map((c) => ({ ...c, group: groupOf(c) }))
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || rank(a.tier) - rank(b.tier) || a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name));
  const end = (page + 1) * PAGE_SIZE;
  return { items: items.slice(page * PAGE_SIZE, end), total: items.length, more: items.length > end };
}

export type NstcRoute = { test: CompetitionRecord; olympiads: { subject: string; short: string }[] };

/** The four NSTC records as one route: one test, then a Pakistan team for each subject's olympiad. */
export function nstcRoute(all: readonly CompetitionRecord[]): NstcRoute | null {
  const rows = all.filter((c) => /^NSTC\b/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  const olympiads = rows.flatMap((c) => {
    const short = /\bfor (I\w+)$/.exec(c.leadsTo ?? "")?.[1];
    return c.subject && short ? [{ subject: c.subject, short }] : [];
  });
  return olympiads.length > 0 ? { test: rows[0], olympiads } : null;
}
