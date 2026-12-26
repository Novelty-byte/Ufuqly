import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import { karachiToday } from "@/core/dates";
import { EXAMPLE } from "@/core/example";
import { allowedLevels } from "@/core/matcher";
import { howSure } from "@/core/past-dates";
import { buildPlan, laneContextOn, planCards, whileYouWait } from "@/core/plan";
import { loadBoardData } from "@/lib/chat/data";
import { serverEnv } from "@/lib/env";
import { planCandidates, planCompetitions, planRecords } from "@/lib/plan/data";

/** The plan a real student with these answers would get. It only reads, and a crowd of visitors shares one copy. */
export async function examplePlan() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 6 * 3600 });
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const at = { db, serverKey: env.SERVER_RECORDS_KEY };
  const today = karachiToday();
  const [records, boards, competitions] = await Promise.all([planCandidates(at, allowedLevels(EXAMPLE.stage)), loadBoardData(db), planCompetitions(at)]);
  const history = boards.history.get(EXAMPLE.board) ?? [];
  const { items, result_estimate } = buildPlan(EXAMPLE, records, history, today);
  return {
    today,
    clock: result_estimate.clock,
    sure: howSure({ clock: result_estimate.clock, board: EXAMPLE.board, stage: EXAMPLE.stage, group: EXAMPLE.student_group, history, today }),
    ctx: laneContextOn(result_estimate, today),
    // read again by id, as a student's own plan does: only then do they come with their US college
    items: planCards(items, await planRecords(at, items.map((i) => i.id)), EXAMPLE.tests),
    wait: whileYouWait(competitions, EXAMPLE, today),
  };
}
