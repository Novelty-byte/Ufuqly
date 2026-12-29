// The daily reminder run and the parts around it, without the web route or the service-role key, so they can
// be tested with fakes. The route is src/app/api/cron/reminders/route.ts.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dueDeadlines, planDeadlines, reminderChanges, reminderEmail, type Deadline, type ReminderRow, type SavedReminder } from "@/core/reminders";
import type { IsoDate } from "@/core/types";
import { loadPlan, loadProfile, planCompetitions, type PlanDb } from "@/lib/plan/data";
import { messagesFor } from "@/messages/all";
import { toLang, type Lang } from "@/messages/lang";

function check<T>(what: string, result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${what}: ${result.error.code ?? ""} ${result.error.message}`);
  return result.data;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Without a secret set, nobody gets in. */
export function cronAllowed(authorization: string | null, secret: string | undefined): boolean {
  if (!secret?.trim() || !authorization) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret.trim()}`));
}

// ---------- The "Stop these emails" link ----------

const sign = (student: string, key: string) => createHmac("sha256", key).update(`stop-reminders:${student}`).digest("hex");

export const stopToken = (student: string, key: string) => `${student}.${sign(student, key)}`;

/** The student a stop link is for, or null when the server didn't make it. */
export function readStopToken(token: string, key: string): string | null {
  const [, student, signature] = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(token) ?? [];
  return student && timingSafeEqual(digest(signature), digest(sign(student, key))) ? student : null;
}

// ---------- The link that proves an address ----------

const signAddress = (what: string, key: string) => createHmac("sha256", key).update(`confirm-reminders:${what}`).digest("hex");

/** Nothing is saved before the tap, so the address travels in the link. `until`: the last day it works. */
export function confirmToken(student: string, email: string, until: IsoDate, key: string): string {
  const what = `${student}.${until}.${Buffer.from(email).toString("base64url")}`;
  return `${what}.${signAddress(what, key)}`;
}

/** Whose reminders go where, or null when the server didn't make the link or it is too old. */
export function readConfirmToken(token: string, key: string, today: IsoDate): { student: string; email: string } | null {
  const [, what, student, until, email, signature] = /^(([0-9a-f-]{36})\.(\d{4}-\d{2}-\d{2})\.([\w-]+))\.([0-9a-f]{64})$/.exec(token) ?? [];
  if (!what || until < today || !timingSafeEqual(digest(signature), digest(signAddress(what, key)))) return null;
  return { student, email: Buffer.from(email, "base64url").toString() };
}

// ---------- The reminder rows ----------

/** The student's deadlines as they are today, with their `reminders` rows brought in step. */
async function syncReminders(at: PlanDb, student: string, today: IsoDate, competitions: ReturnType<typeof planCompetitions>, lang: Lang = "en"): Promise<Deadline[]> {
  const [profile, plan, all, saved] = await Promise.all([
    loadProfile(at.db, student),
    loadPlan(at, student),
    competitions,
    at.db.from("reminders").select("id, item_kind, item_id, send_on, sent").eq("profile_id", student),
  ]);
  const deadlines = profile && plan ? planDeadlines(plan, all, profile, today, messagesFor(lang)) : [];
  const { add, remove } = reminderChanges(check("reminders", saved) as SavedReminder[], deadlines, today);
  if (remove.length) check("reminders", await at.db.from("reminders").delete().eq("profile_id", student).in("id", remove));
  if (add.length) {
    const rows = add.map((row) => ({ ...row, profile_id: student }));
    check("reminders", await at.db.from("reminders").upsert(rows, { onConflict: "profile_id,item_kind,item_id,send_on", ignoreDuplicates: true }));
  }
  return deadlines;
}

/** After a plan is built or reminders are turned on: does nothing for a student without reminders. */
export async function updateReminders(at: PlanDb, student: string, today: IsoDate): Promise<void> {
  const profile = check("profiles", await at.db.from("profiles").select("email_opt_in").eq("id", student).maybeSingle());
  if (profile?.email_opt_in) await syncReminders(at, student, today, planCompetitions(at));
}

// ---------- The daily run ----------

export type Student = { id: string; email: string; lang?: string };
export type RunDeps = {
  today: IsoDate;
  siteUrl: string;
  stopKey: string;
  send(email: { to: string; subject: string; html: string }): Promise<void>;
};
export type RunResult = { students: number; sent: number; failed: number };

const PAGE = 200;
const AT_ONCE = 5;

/** Every student with reminders on, a page at a time. */
export async function* optedIn(db: SupabaseClient): AsyncGenerator<Student[]> {
  for (let after = "00000000-0000-0000-0000-000000000000"; ; ) {
    const page = check("profiles", await db.from("profiles").select("id, email, lang").eq("email_opt_in", true).not("email", "is", null).gt("id", after).order("id").limit(PAGE)) as Student[];
    if (page.length) yield page;
    if (page.length < PAGE) return;
    after = page[page.length - 1].id;
  }
}

async function remind(at: PlanDb, student: Student, competitions: ReturnType<typeof planCompetitions>, deps: RunDeps): Promise<boolean> {
  const lang = toLang(student.lang);
  const deadlines = await syncReminders(at, student.id, deps.today, competitions, lang);
  // The rows are marked first and given back if the email fails, so two runs at once can't both send it.
  const claimed = check(
    "reminders",
    await at.db.from("reminders").update({ sent: true }).eq("profile_id", student.id).eq("sent", false).lte("send_on", deps.today).select("id, item_kind, item_id, send_on"),
  ) as (ReminderRow & { id: number })[];
  const due = dueDeadlines(deadlines, claimed);
  if (!due.length) return false;
  try {
    const links = { plan: `${deps.siteUrl}/plan/${student.id}`, stop: `${deps.siteUrl}/settings?stop=${stopToken(student.id, deps.stopKey)}` };
    await deps.send({ to: student.email, ...reminderEmail(due, deps.today, links, messagesFor(lang), lang) });
    return true;
  } catch (e) {
    check("reminders", await at.db.from("reminders").update({ sent: false }).in("id", claimed.map((r) => r.id)));
    throw e;
  }
}

/** Sends each student one email with everything due. One student's failure never stops the others. */
export async function sendReminders(at: PlanDb, pages: AsyncIterable<Student[]>, deps: RunDeps): Promise<RunResult> {
  const result: RunResult = { students: 0, sent: 0, failed: 0 };
  const competitions = planCompetitions(at);
  competitions.catch(() => {}); // each student's own await reports it
  for await (const page of pages) {
    for (let i = 0; i < page.length; i += AT_ONCE) {
      const outcomes = await Promise.allSettled(page.slice(i, i + AT_ONCE).map((student) => remind(at, student, competitions, deps)));
      for (const outcome of outcomes) {
        result.students++;
        if (outcome.status === "rejected") {
          result.failed++;
          console.error("reminders:", (outcome.reason as Error).message); // never the address
        } else if (outcome.value) result.sent++;
      }
    }
  }
  return result;
}
