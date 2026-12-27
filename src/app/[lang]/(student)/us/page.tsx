import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { Scene } from "@/components/site/scene";
import { CollegeList } from "@/components/us/college-list";
import { withRecords } from "@/core/plan";
import { choseUs } from "@/core/requirements";
import { serverEnv } from "@/lib/env";
import { openColleges } from "@/lib/gradbuddy/open";
import { loadPlan, loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.us.index;
  return { title: `${t.title} | ${messages.site.name}`, description: t.lead };
}

/** What a year at every US college in our records costs, for visitors and for students who chose the US. */
export default async function UsIndex() {
  const messages = await getMessages();
  const t = messages.us.index;
  return (
    <>
      <Scene of="us" />
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <h1 className="text-h2">{t.title}</h1>
        <p className="mt-2 text-lead text-muted-foreground">{t.lead}</p>
        <Suspense fallback={<p className="mt-6 text-muted-foreground">{t.loading}</p>}>
          <Colleges />
        </Suspense>
      </main>
    </>
  );
}

/** The student's own colleges first, once we know who is asking. */
async function Colleges() {
  const messages = await getMessages();
  const t = messages.us.index;
  const db = await supabaseServer();
  const student = await currentUserId(db);
  const [profile, plan] = student ? await Promise.all([loadProfile(db, student), loadPlan({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, student)]) : [null, null];
  // GradBuddy's costs are for a bachelor's degree, so a Master's applicant has none of their own.
  const ids = new Set(plan && profile?.stage !== "bachelors" ? withRecords(plan.items, plan.records).map((i) => i.record.college_unitid) : []);
  const chosen = !profile || choseUs(profile.countries);
  const all = chosen ? await openColleges() : [];
  const own = all.filter((c) => ids.has(c.unitid));
  if (!own.length) {
    return (
      <>
        {chosen ? <CollegeList colleges={all} t={t} pay /> : <p className="mt-6 rounded-card bg-secondary p-5">{t.notChosen}</p>}
        <Link href={plan ? `/plan/${student}` : "/start"} className="mt-8 inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
          {plan ? t.change : messages.shared.start}
        </Link>
      </>
    );
  }
  const others = all.filter((c) => !ids.has(c.unitid));
  return (
    <>
      <h2 className="mt-8 text-h3">{t.own}</h2>
      <CollegeList colleges={own} t={t} />
      {others.length > 0 && (
        <>
          <h2 className="mt-10 text-h3">{t.others}</h2>
          <CollegeList colleges={others} t={t} />
        </>
      )}
    </>
  );
}
