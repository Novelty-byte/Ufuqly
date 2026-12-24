import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { CompetitionList } from "@/components/compete/competition-list";
import { NstcRouteCard } from "@/components/compete/nstc-route";
import { HoldingPage } from "@/components/holding-page";
import { classOf, competitionPage, nstcRoute } from "@/core/compete";
import { karachiToday } from "@/core/dates";
import { loadCompetitions } from "@/lib/compete/data";
import { loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.compete;
  return { title: `${t.title} | ${messages.site.name}`, description: t.lead };
}

export default async function CompetePage() {
  const messages = await getMessages();
  const t = messages.compete;
  return (
    <>
      <Scene of="compete" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Compete />
      </Suspense>
    </>
  );
}

/** The student's class comes from their profile, if this browser has one. */
async function Compete() {
  const messages = await getMessages();
  const t = messages.compete;
  const db = await supabaseServer();
  const [student, all] = await Promise.all([currentUserId(db), loadCompetitions()]);
  const profile = student ? await loadProfile(db, student) : null;
  const schoolClass = classOf(profile?.stage);
  const today = karachiToday();
  const route = nstcRoute(all);
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      <p className="mt-2 max-w-[56ch] text-lead text-muted-foreground">{t.lead}</p>
      {route && <NstcRouteCard route={route} today={today} />}
      <CompetitionList first={competitionPage(all, { tier: null, schoolClass, page: 0 }, today)} schoolClass={schoolClass} today={today} />
      <Link href="/check" className="mt-10 inline-block min-h-11 content-center font-medium text-link underline decoration-link/40 hover:decoration-link">
        {t.checkLink}
      </Link>
    </main>
  );
}
