import { createClient } from "@supabase/supabase-js";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { PlanView } from "@/components/plan/plan-view";
import { Scene } from "@/components/site/scene";
import { karachiToday } from "@/core/dates";
import { EXAMPLE } from "@/core/example";
import { allowedLevels } from "@/core/matcher";
import { buildPlan, planCards, whileYouWait } from "@/core/plan";
import { loadBoardData } from "@/lib/chat/data";
import { serverEnv } from "@/lib/env";
import { planCandidates, planCompetitions } from "@/lib/plan/data";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.example.title} | ${messages.site.name}`, description: messages.example.text };
}

/** The plan a real student with these answers would get. It only reads, and a crowd of visitors shares one copy. */
async function examplePlan() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 6 * 3600 });
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const at = { db, serverKey: env.SERVER_RECORDS_KEY };
  const today = karachiToday();
  const [records, boards, competitions] = await Promise.all([planCandidates(at, allowedLevels(EXAMPLE.stage)), loadBoardData(db), planCompetitions(at)]);
  const { items, result_estimate } = buildPlan(EXAMPLE, records, boards.history.get(EXAMPLE.board) ?? [], today);
  return {
    today,
    clock: result_estimate.clock,
    ctx: { ...result_estimate.lanes, today },
    items: planCards(items, records, EXAMPLE.tests),
    wait: whileYouWait(competitions, EXAMPLE, today),
  };
}

/** A finished plan for a made-up student: no sign-in, no chat, and nothing is saved. */
export default async function ExamplePage() {
  return (
    <>
      <Scene of="plan" />
      <PlanView {...await examplePlan()} own={null} />
    </>
  );
}
