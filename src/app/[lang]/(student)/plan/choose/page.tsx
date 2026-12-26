import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { KeepForm } from "@/components/google/google";
import { HoldingPage } from "@/components/holding-page";
import { Scene } from "@/components/site/scene";
import { formatDate } from "@/core/chat/format";
import { karachiToday } from "@/core/dates";
import { isALevelBoard } from "@/core/result-clock";
import { cancelChoice } from "@/lib/google/actions";
import { loadPlanSummary, type PlanSummary } from "@/lib/plan/data";
import { currentAccount, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.google.choose.title} | ${messages.site.name}`, robots: { index: false } };
}

/** The Google account has a plan and this browser has another: the student picks one. Nothing is deleted before that. */
export default async function ChoosePlanPage() {
  const messages = await getMessages();
  return (
    <>
      <Scene of="plan" />
      <Suspense fallback={<HoldingPage busy title={messages.google.choose.title} text={messages.plan.loading} />}>
        <Choose />
      </Suspense>
    </>
  );
}

async function Choose() {
  const messages = await getMessages();
  const t = messages.google.choose;
  const [db, waiting] = await Promise.all([supabaseServer(), supabaseServer("google")]);
  const [here, google] = await Promise.all([currentAccount(db), currentAccount(waiting)]);
  if (!here?.hidden || !google) redirect("/plan");
  const [mine, theirs] = await Promise.all([loadPlanSummary(db, here.id), loadPlanSummary(waiting, google.id)]);
  if (!mine || !theirs) redirect("/plan");

  const card = (keep: "google" | "here", title: string, plan: PlanSummary) => (
    <li className="flex flex-col rounded-card border bg-card p-5 sm:p-6">
      <h2 className="text-h3">{title}</h2>
      <p className="mt-2">{[(isALevelBoard(plan.board) ? messages.chat.stagesALevel : messages.chat.stages)[plan.stage], ...(plan.student_group ? [messages.chat.groups[plan.student_group]] : [])].join(", ")}</p>
      <p className="mt-1 mb-auto text-small text-muted-foreground">
        {t.count(plan.scholarships)}. {t.made(formatDate(karachiToday(new Date(plan.madeAt))))}.
      </p>
      <KeepForm keep={keep} label={title} />
    </li>
  );
  return (
    <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      <p className="mt-3 max-w-[58ch] text-lead text-muted-foreground">{t.text}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {card("google", t.google, theirs)}
        {card("here", t.here, mine)}
      </ul>
      <form action={cancelChoice} className="mt-6">
        <button className="inline-flex min-h-11 cursor-pointer items-center font-medium text-link underline decoration-link/40 hover:decoration-link">{t.cancel}</button>
      </form>
    </main>
  );
}
