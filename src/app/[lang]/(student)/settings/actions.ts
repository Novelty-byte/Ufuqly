"use server";
// Reminders on (after a link sent to the address) and off, the calendar choices they follow, and "Delete my data". Each action works with the student's own session (RLS); only
// the emailed links work without one, and they need the server's signature.
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { addDays, karachiToday } from "@/core/dates";
import type { CalendarChoices } from "@/core/ics";
import { confirmEmail } from "@/core/reminders";
import { mailSettings, sendEmail } from "@/lib/email";
import { serverEnv } from "@/lib/env";
import { overLimit } from "@/lib/limit";
import { confirmToken, readConfirmToken, readStopToken, updateReminders } from "@/lib/reminders/run";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { messagesFor } from "@/messages/all";
import { toLang } from "@/messages/lang";

/** What a form shows after a try that didn't work; null before one. */
export type ActionError = "invalid" | "failed" | null;
/** The same for the reminders form, or the address that the link went to. */
export type ReminderAnswer = ActionError | "tooMany" | { sentTo: string };

const emailSchema = z.string().trim().max(254).pipe(z.email());

function failed(what: string, e: unknown): "failed" {
  console.error(`${what}:`, (e as Error).message);
  return "failed";
}

/** How long the link in the email works. */
const CONFIRM_DAYS = 3;

/** Sends a link to the address. Nothing is saved yet: a typing mistake must not send a stranger this student's deadlines. */
export async function askForReminders(_: ReminderAnswer, form: FormData): Promise<ReminderAnswer> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return "invalid";
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return "failed";
    const { data, error } = await db.from("profiles").select("lang").eq("id", student).maybeSingle();
    if (error) throw new Error(`profiles: ${error.code}`);
    if (!data) return "failed";
    const key = serverEnv().SERVER_RECORDS_KEY;
    if (await overLimit({ headers: await headers() }, "mail", { db, serverKey: key })) return "tooMany";
    const { env, site } = mailSettings();
    const lang = toLang(data.lang);
    const token = confirmToken(student, email.data, addDays(karachiToday(), CONFIRM_DAYS), key);
    await sendEmail(env, { to: email.data, ...confirmEmail(`${site}/settings?confirm=${token}`, messagesFor(lang), lang) });
  } catch (e) {
    return failed("ask for reminders", e);
  }
  return { sentTo: email.data };
}

/** From that link, on any device. Opening it changes nothing: mail apps open links too. */
export async function confirmReminders(_: ActionError, form: FormData): Promise<ActionError> {
  try {
    const key = serverEnv().SERVER_RECORDS_KEY;
    const asked = readConfirmToken(String(form.get("token")), key, karachiToday());
    if (!asked) return "invalid";
    const db = await supabaseServer();
    const { data: student, error } = await db.rpc("confirm_reminders", { p_key: key, p_profile: asked.student, p_email: asked.email });
    if (error) throw new Error(`confirm_reminders: ${error.code}`);
    if (!student) return "invalid";
    // They are on from here. The rows follow after the reply; on another device, or if that fails, the daily run adds them.
    after(() => updateReminders({ db, serverKey: key }, student, karachiToday()).catch((e: Error) => console.error("update reminders:", e.message)));
  } catch (e) {
    return failed("confirm reminders", e);
  }
  redirect("/settings?done=on");
}

const choicesSchema = z.record(z.union([z.literal("result"), z.uuid()]), z.boolean()).refine((c) => Object.keys(c).length <= 200);

/** What the student ticked in "Add to calendar", kept with their plan. The reminders follow it. */
export async function saveCalendarChoices(choices: CalendarChoices): Promise<ActionError> {
  const parsed = choicesSchema.safeParse(choices);
  if (!parsed.success) return "invalid";
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return "failed";
    const { data, error } = await db.from("plans").update({ calendar_choices: parsed.data }).eq("profile_id", student).select("profile_id");
    if (error) throw new Error(`plans: ${error.code}`);
    if (!data.length) return "failed";
    after(() => updateReminders({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, student, karachiToday()).catch((e: Error) => console.error("update reminders:", e.message)));
  } catch (e) {
    return failed("save calendar choices", e);
  }
  return null;
}

export async function turnOffReminders(): Promise<ActionError> {
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return "failed";
    const off = await db.from("profiles").update({ email: null, email_opt_in: false }).eq("id", student);
    const rows = await db.from("reminders").delete().eq("profile_id", student).eq("sent", false);
    if (off.error || rows.error) throw new Error(`${off.error?.code ?? ""} ${rows.error?.code ?? ""}`);
  } catch (e) {
    return failed("turn off reminders", e);
  }
  refresh();
  return null;
}

/** From the link in an email, on any device. Opening the link changes nothing: mail apps open links too. */
export async function stopReminders(_: ActionError, form: FormData): Promise<ActionError> {
  try {
    const key = serverEnv().SERVER_RECORDS_KEY;
    const student = readStopToken(String(form.get("token")), key);
    if (!student) return "invalid";
    const { error } = await (await supabaseServer()).rpc("stop_reminders", { p_key: key, p_profile: student });
    if (error) throw new Error(`stop_reminders: ${error.code}`);
  } catch (e) {
    return failed("stop reminders", e);
  }
  redirect("/settings?done=stopped");
}

export async function deleteMyData(): Promise<ActionError> {
  try {
    const db = await supabaseServer();
    const { error } = await db.rpc("delete_my_data");
    if (error) throw new Error(`delete_my_data: ${error.code}`);
    await db.auth.signOut({ scope: "local" }); // the account is gone, so this only clears its cookies
  } catch (e) {
    return failed("delete my data", e);
  }
  redirect("/settings?done=deleted");
}
