// POST /api/gradbuddy: what one US college costs, from GradBuddy's Plan API: for the signed-in student's own fields, or
// for a visitor's example subject. Only colleges in our records are answered, so the route can't be used to call
// GradBuddy for anything else.
import { z } from "zod";
import { usColleges } from "@/lib/gradbuddy/open";
import { openCost, studentCost } from "@/lib/gradbuddy/store";
import { loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

const requestSchema = z.object({ unitid: z.string().regex(/^\d{6}$/), campusJob: z.boolean().default(false) });

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply({ error: "bad_request" }, 400);
  try {
    const db = await supabaseServer();
    const [student, colleges] = await Promise.all([currentUserId(db), usColleges()]);
    if (!colleges.some((c) => c.unitid === body.data.unitid)) return reply({ error: "unknown_college" }, 404);
    const profile = student && (await loadProfile(db, student));
    // the costs are for a bachelor's degree, so a Master's applicant's own fields don't count
    const cost = student && profile && profile.stage !== "bachelors" ? await studentCost(db, student, { ...body.data, fields: profile.fields }) : await openCost(db, body.data);
    return cost ? reply(cost, 200) : reply({ error: "unavailable" }, 503);
  } catch (e) {
    console.error("gradbuddy route:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
