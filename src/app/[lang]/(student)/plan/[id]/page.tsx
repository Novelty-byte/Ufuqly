import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { ChatWindow } from "@/components/chat/chat-window";
import { GoogleButton } from "@/components/google/google";
import { HoldingPage } from "@/components/holding-page";
import { PlanView } from "@/components/plan/plan-view";
import { toFacts } from "@/core/chat/profile";
import { karachiToday } from "@/core/dates";
import { howSure } from "@/core/past-dates";
import { laneContextOn, moreToAdd, planCards, whileYouWait } from "@/core/plan";
import { loadBoardData } from "@/lib/chat/data";
import { serverEnv } from "@/lib/env";
import { loadPlan, loadProfile, loadReminderEmail, planCompetitions, planMovedTo } from "@/lib/plan/data";
import { currentAccount, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.plan;
  return { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };
}

export default async function PlanPage({ params }: PageProps<"/[lang]/plan/[id]">) {
  const messages = await getMessages();
  const t = messages.plan;
  return (
    <>
      <Scene of="plan" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Plan params={params} />
      </Suspense>
    </>
  );
}

async function Plan({ params }: Pick<PageProps<"/[lang]/plan/[id]">, "params">) {
  const messages = await getMessages();
  const t = messages.plan;
  const { id } = await params;
  const db = await supabaseServer();
  // The id is the student's own: nobody else's plan opens, whatever the address says.
  const student = await currentAccount(db);
  if (student?.id === id) {
    const at = { db, serverKey: serverEnv().SERVER_RECORDS_KEY };
    const [profile, plan, competitions, reminders, boards] = await Promise.all([loadProfile(db, id), loadPlan(at, id), planCompetitions(at), loadReminderEmail(db, id), loadBoardData(db)]);
    if (profile && plan) {
      const today = karachiToday();
      const items = planCards(plan.items, plan.records, profile.tests);
      const { clock } = plan.estimate;
      const sure = howSure({ clock, board: profile.board, stage: profile.stage, group: profile.student_group, history: boards.history.get(profile.board ?? "") ?? [], today });
      const head = await headers();
      const shareUrl = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}/share/${plan.shareToken}`;
      return (
        <>
          <PlanView sure={sure} plan={{ today, clock, ctx: laneContextOn(plan.estimate, today), items, wait: whileYouWait(competitions, profile, today) }} base={`/plan/${id}`} own={{ more: moreToAdd(competitions, profile, today), choices: plan.choices, todo: plan.todo, shareUrl, reminderEmail: reminders?.email ?? null, google: student.google }} />
          {/* its own boundary, so the plan and the chat start up one after the other */}
          <Suspense>
            <ChatWindow planFacts={toFacts(profile)} />
          </Suspense>
        </>
      );
    }
  }
  const moved = student && student.id !== id && (await planMovedTo(db, id));
  if (moved) redirect(`/plan/${moved}`);
  return (
    <HoldingPage title={t.missing} text={t.missingText}>
      <GoogleButton from="start" />
      <Link href="/start" className="inline-flex min-h-11 items-center font-medium text-link underline">
        {t.start}
      </Link>
    </HoldingPage>
  );
}
