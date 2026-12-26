import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { LaneView } from "@/components/plan/lane-view";
import { Scene } from "@/components/site/scene";
import { karachiToday } from "@/core/dates";
import { isLaneGroup, laneContextOn, planCards, whileYouWait } from "@/core/plan";
import { serverEnv } from "@/lib/env";
import { loadPlan, loadProfile, planCompetitions } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";

type Props = PageProps<"/[lang]/plan/[id]/[lane]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const messages = await getMessages();
  const { lane } = await params;
  return { title: `${isLaneGroup(lane) ? messages.plan.lanes[lane].title : messages.plan.title} | ${messages.site.name}`, robots: { index: false } };
}

/** One category of the student's plan with all its scholarships. "Show all" on the plan leads here. */
export default async function LanePage({ params, searchParams }: Props) {
  const messages = await getMessages();
  const t = messages.plan;
  return (
    <>
      <Scene of="plan" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Lane params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Lane({ params, searchParams }: Props) {
  const messages = await getMessages();
  const t = messages.plan;
  const [{ id, lane }, { late, free }] = await Promise.all([params, searchParams]);
  if (!isLaneGroup(lane)) notFound();
  const db = await supabaseServer();
  // The id is the student's own, as on the plan's page
  if ((await currentUserId(db)) === id) {
    const at = { db, serverKey: serverEnv().SERVER_RECORDS_KEY };
    const [profile, plan, competitions] = await Promise.all([loadProfile(db, id), loadPlan(at, id), planCompetitions(at)]);
    if (profile && plan) {
      const today = karachiToday();
      const data = { today, clock: plan.estimate.clock, ctx: laneContextOn(plan.estimate, today), items: planCards(plan.items, plan.records, profile.tests), wait: whileYouWait(competitions, profile, today) };
      return <LaneView plan={data} group={lane} base={`/plan/${id}`} todo={plan.todo} start={{ late: late === "1", free: free === "1" }} />;
    }
  }
  return (
    <HoldingPage title={t.missing} text={t.missingText}>
      <Link href="/start" className="inline-flex min-h-11 items-center font-medium text-link underline">
        {t.start}
      </Link>
    </HoldingPage>
  );
}
