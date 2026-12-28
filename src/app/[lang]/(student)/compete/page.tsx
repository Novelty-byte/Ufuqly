import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { CompetitionList } from "@/components/compete/competition-list";
import { NstcRouteCard } from "@/components/compete/nstc-route";
import { HoldingPage } from "@/components/holding-page";
import { classOf, competitionPage, nstcRoute, studentOf } from "@/core/compete";
import { isALevelBoard } from "@/core/result-clock";
import { karachiToday } from "@/core/dates";
import { loadCompetitions } from "@/lib/compete/data";
import { loadProfile } from "@/lib/plan/data";
import { loadSaved } from "@/lib/saved/data";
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

/** The class, age, group and fields come from the student's profile, if this browser has one. */
async function Compete() {
  const messages = await getMessages();
  const t = messages.compete;
  const db = await supabaseServer();
  const [student, all] = await Promise.all([currentUserId(db), loadCompetitions()]);
  const [profile, rows] = student ? await Promise.all([loadProfile(db, student), loadSaved(db, student)]) : [null, []];
  const schoolClass = classOf(profile?.stage);
  const own = profile && studentOf(profile);
  const names = profile && [
    (isALevelBoard(profile.board) ? messages.chat.stagesALevel : messages.chat.stages)[profile.stage],
    ...(profile.student_group ? [messages.chat.groups[profile.student_group]] : []),
    ...profile.fields.map((f) => messages.chat.fields[f]),
  ];
  const today = karachiToday();
  const route = nstcRoute(all, own);
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      <p className="mt-2 max-w-[56ch] text-lead text-muted-foreground">{t.lead}</p>
      {route && <NstcRouteCard route={route} today={today} />}
      <p className="mt-8 max-w-[64ch]">{names ? t.pickedFor(names.join(", ")) : t.notPicked}</p>
      <Link href="/start" className="inline-block min-h-11 content-center font-medium text-link underline decoration-link/40 hover:decoration-link">
        {names ? t.changeDetails : t.addDetails}
      </Link>
      {/* the key: other details are another list, also for a visitor who comes back to this page after the chat */}
      <CompetitionList key={JSON.stringify(own)} first={competitionPage(all, { tier: null, schoolClass, page: 0, student: own }, today)} schoolClass={schoolClass} mine={own !== null} today={today} saved={rows.filter((r) => r.kind === "competition" && !r.removed).map((r) => r.id)} />
      <Link href="/check" className="mt-10 inline-block min-h-11 content-center font-medium text-link underline decoration-link/40 hover:decoration-link">
        {t.checkLink}
      </Link>
    </main>
  );
}
