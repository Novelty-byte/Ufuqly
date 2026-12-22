// GET /api/competitions?tier=S&class=11&page=0: one page of /compete. Competitions are public listings, so
// anyone may ask; the browser still can't read the table itself.
import { z } from "zod";
import { CLASSES, competitionPage, TIERS } from "@/core/compete";
import { karachiToday } from "@/core/dates";
import { loadCompetitions } from "@/lib/compete/data";

const querySchema = z.object({
  tier: z.enum(TIERS).nullable(),
  schoolClass: z.coerce.number().pipe(z.literal(CLASSES)).nullable(),
  page: z.coerce.number().int().min(0).max(100),
});

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = querySchema.safeParse({ tier: params.get("tier"), schoolClass: params.get("class"), page: params.get("page") ?? 0 });
  if (!query.success) return reply({ error: "bad_request" }, 400);
  try {
    return reply(competitionPage(await loadCompetitions(), query.data, karachiToday()), 200);
  } catch (e) {
    console.error("competitions route:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
