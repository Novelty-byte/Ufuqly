// Email reminders 30, 7 and 1 days before each deadline in the plan. The deadlines are the calendar's
// (./ics.ts), so `deadline_varies` records, Next cycle records and passed deadlines never get one.
import type { Messages } from "@/messages/en";
import { HTML_LANG, type Lang } from "../messages/lang";
import { formatDate } from "./chat/format";
import { addDays, daysBetween } from "./dates";
import { ALERT_DAYS, calendarEvents, isPicked, pickCalendar, type CalendarChoices } from "./ics";
import { groupByLane, moreToAdd, whileYouWait, withRecords, type PlanCompetition, type WaitProfile, type PlanRecord, type SavedEstimate, type SavedItem } from "./plan";
import type { IsoDate } from "./types";

export type Deadline = { kind: "scholarship" | "competition"; id: string; date: IsoDate; title: string; url: string | null };
/** A row of `reminders`. */
export type ReminderRow = { item_kind: Deadline["kind"]; item_id: string; send_on: IsoDate };
export type SavedReminder = ReminderRow & { id: number; sent: boolean };

/** Every deadline the student can still make and hasn't taken out of their calendar, with any they added, soonest first. */
export function planDeadlines(
  plan: { items: readonly SavedItem[]; estimate: SavedEstimate; records: readonly PlanRecord[]; choices: CalendarChoices },
  competitions: readonly PlanCompetition[],
  profile: WaitProfile,
  today: IsoDate,
  messages: Messages,
): Deadline[] {
  const placed = Object.values(groupByLane(withRecords(plan.items, plan.records), { ...plan.estimate.lanes, today })).flat();
  const more = moreToAdd(competitions, profile, today);
  const all = {
    today,
    labels: { ...messages.calendar, ...messages.email.titles },
    result: null,
    scholarships: placed.map(({ item, lane }) => ({ ...item.record, placement: lane.placement, uploadBy: lane.uploadBy })),
    competitions: [...whileYouWait(competitions, profile, today), ...more],
  };
  return calendarEvents(pickCalendar(all, isPicked(plan.choices, more))).flatMap(({ item, date, title, url }) => (item ? [{ ...item, date, title, url: url ?? null }] : []));
}

const sendDays = (d: Deadline): IsoDate[] => ALERT_DAYS.map((days) => addDays(d.date, -days));
const keyOf = (r: ReminderRow) => `${r.item_kind} ${r.item_id} ${r.send_on}`;

/**
 * What to change so the saved rows match the plan as it is now: rows to add, from today on, and unsent rows
 * whose deadline moved or left the plan. A day the cron missed stays, so its reminder goes out late, not never.
 */
export function reminderChanges(saved: readonly SavedReminder[], deadlines: readonly Deadline[], today: IsoDate): { add: ReminderRow[]; remove: number[] } {
  const wanted = new Map(deadlines.flatMap((d) => sendDays(d).map((send_on): ReminderRow => ({ item_kind: d.kind, item_id: d.id, send_on }))).map((r) => [keyOf(r), r]));
  const have = new Set(saved.map(keyOf));
  return {
    add: [...wanted].filter(([key, row]) => row.send_on >= today && !have.has(key)).map(([, row]) => row),
    remove: saved.filter((r) => !r.sent && !wanted.has(keyOf(r))).map((r) => r.id),
  };
}

/** The deadlines these rows are about. */
export const dueDeadlines = (deadlines: readonly Deadline[], rows: readonly ReminderRow[]): Deadline[] =>
  deadlines.filter((d) => rows.some((r) => r.item_kind === d.kind && r.item_id === d.id && sendDays(d).includes(r.send_on)));

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (href: string, text: string) => `<a href="${escapeHtml(href)}" style="color:#1d6f96">${escapeHtml(text)}</a>`;

/** One email for everything due today. The days left are counted now, so a late reminder is still right. */
export function reminderEmail(due: readonly Deadline[], today: IsoDate, links: { plan: string; stop: string }, messages: Messages, lang: Lang = "en"): { subject: string; html: string } {
  const t = messages.email;
  const left = (d: Deadline) => t.daysLeft(daysBetween(today, d.date));
  const subject = due.length === 1 ? t.subjectOne(left(due[0]), due[0].title) : t.subjectMany(due.length, left(due[0]).toLowerCase());
  const items = due.map(
    (d) => `<li style="margin:0 0 16px"><strong>${escapeHtml(d.title)}</strong><br>${escapeHtml(t.when(formatDate(d.date), left(d)))}${d.url ? `<br>${link(d.url, t.official)}` : ""}</li>`,
  );
  const body = `<ul style="margin:0;padding:0;list-style:none">${items.join("")}</ul>
<p style="margin:0">${link(links.plan, t.plan)}<br><span style="color:#5e667a;font-size:14px">${escapeHtml(t.planNote)}</span></p>`;
  return { subject, html: page(t.heading(due.length), body, `${escapeHtml(t.why)} ${link(links.stop, t.stop)}`, messages, lang) };
}

/** Asks whether an address belongs to the student who typed it. Reminders start after the tap behind this link. */
export function confirmEmail(href: string, messages: Messages, lang: Lang = "en"): { subject: string; html: string } {
  const t = messages.email.confirm;
  const body = `<p style="margin:0 0 16px">${escapeHtml(t.text)}</p>
<p style="margin:0"><strong>${link(href, t.link)}</strong></p>`;
  return { subject: t.subject, html: page(t.subject, body, escapeHtml(t.notYou), messages, lang) };
}

const page = (heading: string, body: string, foot: string, messages: Messages, lang: Lang) => `<!doctype html><html lang="${HTML_LANG[lang]}"><body style="margin:0;padding:24px;background:#f4f6fa;color:#121a33;font:16px/1.6 Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border-radius:20px">
<p style="margin:0 0 8px;color:#1d6f96"><strong>${messages.site.name}</strong></p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${escapeHtml(heading)}</h1>
${body}
</div>
<p style="max-width:560px;margin:16px auto 0;color:#5e667a;font-size:14px">${foot}</p>
</body></html>`;
