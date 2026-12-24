import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { withRecords } from "@/core/plan";
import { serverEnv } from "@/lib/env";
import { loadPlan, loadProfile } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.us.index;
  return { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };
}

export default async function UsIndex() {
  const messages = await getMessages();
  const t = messages.us.index;
  return (
    <>
      <Scene of="us" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Colleges />
      </Suspense>
    </>
  );
}

/** The US colleges in the student's own plan. Each one's costs are on /us/[unitid]. */
async function Colleges() {
  const messages = await getMessages();
  const t = messages.us.index;
  const db = await supabaseServer();
  const student = await currentUserId(db);
  const [profile, plan] = student ? await Promise.all([loadProfile(db, student), loadPlan({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, student)]) : [null, null];
  // GradBuddy's costs are for a bachelor's degree, so a Master's applicant has none.
  const colleges = plan && profile?.stage !== "bachelors" ? withRecords(plan.items, plan.records).filter((i) => i.record.college_unitid) : [];
  if (!colleges.length) {
    return (
      <HoldingPage title={t.none} text={t.noneText}>
        <Link href={plan ? `/plan/${student}` : "/start"} className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
          {plan ? t.change : messages.plan.start}
        </Link>
      </HoldingPage>
    );
  }
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      <p className="mt-2 text-lead text-muted-foreground">{t.lead}</p>
      <ul className="mt-6 space-y-3">
        {colleges.map(({ record }) => (
          <li key={record.id}>
            <Link href={`/us/${record.college_unitid}`} className="card-line group/go flex min-h-16 items-center justify-between gap-4 rounded-card border bg-card px-5 py-4 font-medium transition-colors duration-(--motion-fast) hover:border-link">
              {record.name}
              <ArrowRight aria-hidden className="size-5 shrink-0 text-link transition-transform group-hover/go:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
