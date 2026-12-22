// POST /api/build-plan: matches the signed-in student's saved profile and saves their plan. It takes no
// body: the profile comes from the database, through the student's own session.
import { after } from "next/server";
import { karachiToday } from "@/core/dates";
import { allowedLevels } from "@/core/matcher";
import { buildPlan } from "@/core/plan";
import { loadBoardData } from "@/lib/chat/data";
import { serverEnv } from "@/lib/env";
import { loadProfile, planCandidates, savePlan } from "@/lib/plan/data";
import { updateReminders } from "@/lib/reminders/run";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST() {
  try {
    const db = await supabaseServer();
    const id = await currentUserId(db);
    if (!id) return reply({ error: "not_signed_in" }, 401);
    const [profile, boardData] = await Promise.all([loadProfile(db, id), loadBoardData(db)]);
    if (!profile) return reply({ error: "no_profile" }, 409);
    const candidates = await planCandidates({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, allowedLevels(profile.stage));
    const today = karachiToday();
    await savePlan(db, id, buildPlan(profile, candidates, boardData.history.get(profile.board ?? "") ?? [], today));
    // After the reply, so the student never waits for it. If it fails, the daily run brings the reminders in step.
    after(() => updateReminders({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, id, today).catch((e: Error) => console.error("update reminders:", e.message)));
    return reply({ id }, 200);
  } catch (e) {
    console.error("build plan:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
