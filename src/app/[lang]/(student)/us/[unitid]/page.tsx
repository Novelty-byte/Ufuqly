import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { cn } from "cn";
import { HoldingPage } from "@/components/holding-page";
import { SaveButton } from "@/components/saved/save-button";
import { CollegeCostView } from "@/components/us/college-cost";
import { withRecords, type PlanRecord } from "@/core/plan";
import { choseUs, type FieldKey } from "@/core/requirements";
import { serverEnv } from "@/lib/env";
import { usColleges } from "@/lib/gradbuddy/open";
import { openCost, studentCost } from "@/lib/gradbuddy/store";
import { loadPlan, loadProfile } from "@/lib/plan/data";
import { isSaved, loadSaved, savedOutsidePlan } from "@/lib/saved/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.us;
  return { title: `${t.section} | ${messages.site.name}`, robots: { index: false } };
}

const linkClass = "inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link";

export default async function CollegePage({ params }: PageProps<"/[lang]/us/[unitid]">) {
  const messages = await getMessages();
  const t = messages.us;
  return (
    <>
      <Scene of="college" />
      <Suspense fallback={<HoldingPage busy title={t.section} text={t.loading} />}>
        <College params={params} />
      </Suspense>
    </>
  );
}

/**
 * Every US college in our records opens for visitors and for students who chose the US, or saved its scholarship: for the
 * student's own fields when we know them, else for the example subject.
 */
async function College({ params }: Pick<PageProps<"/[lang]/us/[unitid]">, "params">) {
  const messages = await getMessages();
  const t = messages.us;
  const { unitid } = await params;
  const db = await supabaseServer();
  const [student, colleges] = await Promise.all([currentUserId(db), usColleges()]);
  const at = { db, serverKey: serverEnv().SERVER_RECORDS_KEY };
  const [profile, plan, rows] = student ? await Promise.all([loadProfile(db, student), loadPlan(at, student), loadSaved(db, student)]) : [null, null, []];
  const there = (r: PlanRecord) => r.college_unitid === unitid;
  const record = plan && (withRecords(plan.items, plan.records).map((i) => i.record).find(there) ?? (await savedOutsidePlan(at, rows, plan)).find(there));
  if (!colleges.some((c) => c.unitid === unitid)) {
    return (
      <HoldingPage title={t.missing} text={t.missingText}>
        <Link href="/us" className={linkClass}>
          {t.index.title}
        </Link>
      </HoldingPage>
    );
  }
  if (profile && !record && !choseUs(profile.countries)) {
    return (
      <HoldingPage title={t.section} text={t.index.notChosen}>
        <Link href={plan ? `/plan/${student}` : "/start"} className={linkClass}>
          {plan ? t.index.change : messages.shared.start}
        </Link>
      </HoldingPage>
    );
  }
  // GradBuddy's costs are for a bachelor's degree, so a Master's applicant's own fields don't count.
  const own = student && profile && profile.stage !== "bachelors" ? { student, fields: profile.fields } : null;
  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10">
      <Link href={record ? `/s/${record.id}` : "/us"} className={linkClass}>
        <ArrowLeft aria-hidden className="size-4 shrink-0" />
        {record ? record.name : t.index.title}
      </Link>
      <h1 className="mt-3 text-h2">{t.section}</h1>
      {record && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3">
          <SaveButton kind="scholarship" id={record.id} name={record.name} saved={isSaved(rows, "scholarship", record.id)} />
        </div>
      )}
      <Suspense fallback={<p className="mt-6 text-lead text-muted-foreground">{t.asking}</p>}>
        <Cost own={own} unitid={unitid} />
      </Suspense>
      {!own && (
        <Link href="/start" className={cn(linkClass, "mt-6")}>
          {messages.shared.start}
        </Link>
      )}
    </main>
  );
}

async function Cost({ own, unitid }: { own: { student: string; fields: FieldKey[] } | null; unitid: string }) {
  const messages = await getMessages();
  const t = messages.us;
  const db = await supabaseServer();
  const cost = own ? await studentCost(db, own.student, { unitid, fields: own.fields, campusJob: false }) : await openCost(db, { unitid, campusJob: false });
  if (!cost) {
    return (
      <div className="mt-6 rounded-card bg-secondary p-5">
        <p>{t.unavailable}</p>
        {/* a plain link, so the page is asked for again */}
        <a href={`/us/${unitid}`} className={linkClass}>
          {t.again}
        </a>
      </div>
    );
  }
  return (
    <>
      <p className="mt-2 text-lead text-muted-foreground">{t.lead(cost.college)}</p>
      <CollegeCostView unitid={unitid} cost={cost} example={!own} />
    </>
  );
}
