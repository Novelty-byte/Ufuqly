// GET /api/competitions?tier=S&class=11&page=0: one page of /compete. Competitions are public listings, so
// anyone may ask; the browser still can't read the table itself. With mine=1 the student's own profile decides the
// order: it is read here from their session, so nothing about them is in the address.
import { z } from "zod";
import { CLASSES, competitionPage, studentOf, TIERS } from "@/core/compete";
import { karachiToday } from "@/core/dates";
import { loadCompetitions } from "@/lib/compete/data";
import { loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

const querySchema = z.object({
  tier: z.enum(TIERS).nullable(),
  schoolClass: z.coerce.number().pipe(z.literal(CLASSES)).nullable(),
  hackathons: z.literal("1").nullable().transform(Boolean),
  mine: z.literal("1").nullable().transform(Boolean),
  page: z.coerce.number().int().min(0).max(100),
});

async function ownStudent() {
  const db = await supabaseServer();
  const id = await currentUserId(db);
  const profile = id ? await loadProfile(db, id) : null;
  return profile && studentOf(profile);
}

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = querySchema.safeParse({ tier: params.get("tier"), schoolClass: params.get("class"), hackathons: params.get("hackathons"), mine: params.get("mine"), page: params.get("page") ?? 0 });
  if (!query.success) return reply({ error: "bad_request" }, 400);
  try {
    const [all, student] = await Promise.all([loadCompetitions(), query.data.mine ? ownStudent() : null]);
    return reply(competitionPage(all, { ...query.data, student }, karachiToday()), 200);
  } catch (e) {
    console.error("competitions route:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
