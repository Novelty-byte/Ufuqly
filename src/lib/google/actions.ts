"use server";
// The buttons for Google sign-in. Students never need them: a plan is made without signing in.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { karachiToday } from "@/core/dates";
import { serverEnv } from "@/lib/env";
import { updateReminders } from "@/lib/reminders/run";
import { currentAccount, dropWaiting, supabaseServer } from "@/lib/supabase/server";
import { join } from "./session";

export type GoogleError = "failed" | null;

function failed(what: string, e: unknown): "failed" {
  console.error(`${what}:`, (e as Error).message);
  return "failed";
}

/** Off to Google. It comes back to /auth/callback. */
export async function toGoogle(_: GoogleError, form: FormData): Promise<GoogleError> {
  let url: string;
  try {
    const origin = (await headers()).get("origin");
    const { data, error } = await (await supabaseServer("google")).auth.signInWithOAuth({
      provider: "google",
      // always asks which account: on a shared phone the last one may be somebody else's
      options: { redirectTo: `${origin}/auth/callback?from=${form.get("from") === "start" ? "start" : "plan"}`, queryParams: { prompt: "select_account" } },
    });
    if (error) throw error;
    url = data.url;
  } catch (e) {
    return failed("to Google", e);
  }
  redirect(url);
}

/** The answer on /plan/choose. The other plan is deleted. */
export async function choosePlan(_: GoogleError, form: FormData): Promise<GoogleError> {
  const keep = form.get("keep");
  if (keep !== "google" && keep !== "here") return "failed";
  let id: string;
  try {
    const waiting = await supabaseServer("google");
    const [here, google] = await Promise.all([currentAccount(await supabaseServer()), currentAccount(waiting)]);
    if (!here?.hidden || !google) return "failed";
    id = google.id;
    await join(waiting, here.id, keep === "google");
    const db = await supabaseServer(); // the Google account's own session by now
    after(() => updateReminders({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, id, karachiToday()).catch((e: Error) => console.error("update reminders:", e.message)));
  } catch (e) {
    return failed("choose plan", e);
  }
  redirect(`/plan/${id}${keep === "google" ? "?google=opened" : ""}`);
}

/** "Leave both as they are": this browser goes on as if Google had never been asked. */
export async function cancelChoice(): Promise<void> {
  await (await supabaseServer("google")).auth.signOut({ scope: "local" });
  await dropWaiting();
  redirect("/plan");
}

/** Takes the plan off this device. It stays in the Google account. */
export async function signOut(): Promise<GoogleError> {
  const { error } = await (await supabaseServer()).auth.signOut({ scope: "local" });
  if (error) return failed("sign out", error);
  redirect("/settings?done=out");
}
