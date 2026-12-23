// POST /api/gradbuddy: what one US college costs the signed-in student, from GradBuddy's Plan API. Only
// colleges in their own plan are answered, so the route can't be used to call GradBuddy for anything else.
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { studentCost } from "@/lib/gradbuddy/store";
import { loadPlan, loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

const requestSchema = z.object({ unitid: z.string().regex(/^\d{6}$/), campusJob: z.boolean().default(false) });

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply({ error: "bad_request" }, 400);
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return reply({ error: "not_signed_in" }, 401);
    const [profile, plan] = await Promise.all([loadProfile(db, student), loadPlan({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, student)]);
    if (!profile || profile.stage === "bachelors" || !plan?.records.some((r) => r.college_unitid === body.data.unitid)) return reply({ error: "not_in_plan" }, 404);
    const cost = await studentCost(db, student, { ...body.data, fields: profile.fields });
    return cost ? reply(cost, 200) : reply({ error: "unavailable" }, 503);
  } catch (e) {
    console.error("gradbuddy route:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
