import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CompetitionDetails, TierBadge } from "@/components/compete/competition-card";
import { Link } from "@/components/flight/link";
import { HoldingPage } from "@/components/holding-page";
import { Scene } from "@/components/site/scene";
import { classOf, competitionPage, studentOf } from "@/core/compete";
import { karachiToday } from "@/core/dates";
import { loadCompetitions } from "@/lib/compete/data";
import { loadProfile } from "@/lib/plan/data";
import { isSaved, loadSaved } from "@/lib/saved/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.compete.title} | ${messages.site.name}`, robots: { index: false } };
}

const linkClass = "inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link";

export default async function CompetitionPage({ params }: PageProps<"/[lang]/c/[id]">) {
  const messages = await getMessages();
  return (
    <>
      <Scene of="compete" />
      <Suspense fallback={<HoldingPage busy title={messages.compete.title} text={messages.competition.loading} />}>
        <Competition params={params} />
      </Suspense>
    </>
  );
}

/** Competitions are public listings, so any of them opens, with or without a plan. */
async function Competition({ params }: Pick<PageProps<"/[lang]/c/[id]">, "params">) {
  const messages = await getMessages();
  const t = messages.competition;
  const { id } = await params;
  const db = await supabaseServer();
  const [student, all] = await Promise.all([currentUserId(db), loadCompetitions()]);
  const found = all.find((c) => c.id === id);
  if (!found) {
    return (
      <HoldingPage title={t.missing} text={t.missingText}>
        <Link href="/compete" className={linkClass}>
          {t.back}
        </Link>
      </HoldingPage>
    );
  }
  const [profile, rows] = student ? await Promise.all([loadProfile(db, student), loadSaved(db, student)]) : [null, []];
  const today = karachiToday();
  // as in the list, so "Fits ..." says the same here; one that isn't for this student has no such line
  const [item = { ...found, group: "other" as const, fits: [] }] = competitionPage([found], { tier: null, schoolClass: classOf(profile?.stage), page: 0, student: profile && studentOf(profile) }, today).items;
  return (
    <main className="mx-auto max-w-3xl px-5 pt-6 pb-16 sm:px-6 sm:pt-10">
      <Link href="/compete" className={linkClass}>
        <ArrowLeft aria-hidden className="size-4" />
        {t.back}
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-h2">{found.name}</h1>
        <TierBadge tier={found.tier} />
      </div>
      <section aria-label={found.name} className="mt-6 rounded-card border bg-card p-5 sm:p-6">
        <CompetitionDetails c={item} today={today} saved={isSaved(rows, "competition", found.id)} />
      </section>
    </main>
  );
}
