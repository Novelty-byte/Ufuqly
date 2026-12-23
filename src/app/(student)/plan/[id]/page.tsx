import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ChatWindow } from "@/components/chat/chat-window";
import { HoldingPage } from "@/components/holding-page";
import { PlanView } from "@/components/plan/plan-view";
import { toFacts } from "@/core/chat/profile";
import { karachiToday } from "@/core/dates";
import { noUpfrontCost, readiness, whileYouWait, withRecords } from "@/core/plan";
import { serverEnv } from "@/lib/env";
import { loadPlan, loadProfile, loadReminderEmail, planCompetitions } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { messages } from "@/messages/en";

const t = messages.plan;

export const metadata: Metadata = { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };

export default function PlanPage({ params }: PageProps<"/plan/[id]">) {
  return (
    <>
      <Scene of="plan" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Plan params={params} />
      </Suspense>
    </>
  );
}

async function Plan({ params }: Pick<PageProps<"/plan/[id]">, "params">) {
  const { id } = await params;
  const db = await supabaseServer();
  // The id is the student's own: nobody else's plan opens, whatever the address says.
  if ((await currentUserId(db)) === id) {
    const at = { db, serverKey: serverEnv().SERVER_RECORDS_KEY };
    const [profile, plan, competitions, reminders] = await Promise.all([loadProfile(db, id), loadPlan(at, id), planCompetitions(at), loadReminderEmail(db, id)]);
    if (profile && plan) {
      const today = karachiToday();
      const items = withRecords(plan.items, plan.records).map((item) => ({
        ...item,
        readiness: readiness(item.record, profile.tests),
        free: noUpfrontCost(item.record, profile.tests),
      }));
      const head = await headers();
      const shareUrl = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}/share/${plan.shareToken}`;
      return (
        <>
          <PlanView today={today} clock={plan.estimate.clock} ctx={{ ...plan.estimate.lanes, today }} items={items} wait={whileYouWait(competitions, profile, today)} shareUrl={shareUrl} reminderEmail={reminders?.email ?? null} />
          {/* its own boundary, so the plan and the chat start up one after the other */}
          <Suspense>
            <ChatWindow planFacts={toFacts(profile)} />
          </Suspense>
        </>
      );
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
