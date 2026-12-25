"use server";
// Reminders on and off, the calendar choices they follow, and "Delete my data". Each action works with the student's own session (RLS); only
// the emailed stop link works without one, and it needs the server's signature.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { karachiToday } from "@/core/dates";
import type { CalendarChoices } from "@/core/ics";
import { serverEnv } from "@/lib/env";
import { readStopToken, updateReminders } from "@/lib/reminders/run";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

/** What a form shows after a try that didn't work; null before one. */
export type ActionError = "invalid" | "failed" | null;

const emailSchema = z.string().trim().max(254).pipe(z.email());

function failed(what: string, e: unknown): "failed" {
  console.error(`${what}:`, (e as Error).message);
  return "failed";
}

export async function turnOnReminders(_: ActionError, form: FormData): Promise<ActionError> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return "invalid";
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return "failed";
    const { data, error } = await db.from("profiles").update({ email: email.data, email_opt_in: true }).eq("id", student).select("id");
    if (error) throw new Error(`profiles: ${error.code}`);
    if (!data.length) return "failed";
    // They are on from here. The rows follow after the reply; if that fails, the daily run adds them.
    after(() => updateReminders({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, student, karachiToday()).catch((e: Error) => console.error("update reminders:", e.message)));
  } catch (e) {
    return failed("turn on reminders", e);
  }
  refresh();
  return null;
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
