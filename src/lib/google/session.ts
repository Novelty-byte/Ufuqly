// The Google session waits in cookies of its own beside the student's, until it is clear which plan to keep. So a
// sign-in that fails or is called off changes nothing here, and holding both sessions proves that both are theirs.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { keepsGoogles, onArrival, type Holds } from "@/core/google";
import { serverEnv } from "@/lib/env";
import { dropWaiting, currentAccount, supabaseServer } from "@/lib/supabase/server";

async function holds(db: SupabaseClient, id: string): Promise<Holds> {
  const [plan, answers] = await Promise.all([
    db.from("plans").select("id", { count: "exact", head: true }).eq("profile_id", id),
    db.from("profiles").select("id", { count: "exact", head: true }).eq("id", id),
  ]);
  if (plan.error || answers.error) throw new Error(`plans and profiles: ${plan.error?.code ?? ""} ${answers.error?.code ?? ""}`);
  return plan.count ? "plan" : answers.count ? "answers" : "nothing";
}

/** Moves what this browser's account holds into the Google account, and makes that one the student's session. */
export async function join(waiting: SupabaseClient, from: string, keepGoogles: boolean): Promise<void> {
  const { error } = await waiting.rpc("join_accounts", { p_key: serverEnv().SERVER_RECORDS_KEY, p_from: from, p_keep_mine: keepGoogles });
  if (error) throw new Error(`join_accounts: ${error.code}`);
  await takeOver(waiting);
}

async function takeOver(waiting: SupabaseClient): Promise<void> {
  const { data } = await waiting.auth.getSession();
  if (!data.session) throw new Error("no Google session");
  const { access_token, refresh_token } = data.session;
  const { error } = await (await supabaseServer()).auth.setSession({ access_token, refresh_token });
  if (error) throw new Error(`session: ${error.code}`);
  await dropWaiting();
}

/** After Google has signed the student in. Returns the page to show. */
export async function arrive(waiting: SupabaseClient): Promise<string> {
  const db = await supabaseServer();
  const [here, google] = await Promise.all([currentAccount(db), currentAccount(waiting)]);
  if (!google) throw new Error("no Google session");
  const [holdsHere, holdsGoogle] = await Promise.all([here ? holds(db, here.id) : ("nothing" as const), holds(waiting, google.id)]);
  const [planHere, planGoogle] = [holdsHere === "plan", holdsGoogle === "plan"];
  const next = onArrival(here, google, { here: planHere, google: planGoogle });
  if (next === "ask") return "/plan/choose";
  if (next === "join") await join(waiting, here!.id, keepsGoogles(holdsHere, holdsGoogle));
  if (next === "open") await takeOver(waiting);
  if (next === "same") {
    await db.auth.refreshSession(); // so it knows about Google
    await dropWaiting();
    return planHere ? `/plan/${google.id}` : "/start?google=none";
  }
  if (planGoogle) return `/plan/${google.id}?google=opened`;
  return next === "join" && planHere ? `/plan/${google.id}` : "/start?google=none";
}
