import { ArrowLeft, ArrowRight, Check, CircleAlert, CircleHelp, Contrast, X } from "lucide-react";
import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { Suspense, type ReactNode } from "react";
import { HoldingPage } from "@/components/holding-page";
import { coveredList, OfficialLink } from "@/components/plan/plan-card";
import { TodoList } from "@/components/plan/todo-list";
import { SaveButton } from "@/components/saved/save-button";
import { GapFigure, GapWords } from "@/components/us/gap";
import { formatDate } from "@/core/chat/format";
import { ruleText } from "@/core/chat/reply";
import { daysBetween, karachiToday } from "@/core/dates";
import { placeRecord, type LaneResult } from "@/core/lanes";
import { scoreRecord, type ScoreParts } from "@/core/matcher";
import { fullyFunded, laneContextOn, readiness, toMatchProfile, withRecords, type PlanProfile, type PlanRecord } from "@/core/plan";
import { todoSteps } from "@/core/todo";
import { COVERAGE_ITEMS, type CoverageValue, type IsoDate } from "@/core/types";
import { serverEnv } from "@/lib/env";
import { studentCost } from "@/lib/gradbuddy/store";
import { loadPlan, loadProfile } from "@/lib/plan/data";
import { isSaved, loadSaved, savedOutsidePlan } from "@/lib/saved/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";
import type { Messages } from "@/messages/en";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.chat.card.scholarship} | ${messages.site.name}`, robots: { index: false } };
}

export default async function ScholarshipPage({ params }: PageProps<"/[lang]/s/[id]">) {
  const messages = await getMessages();
  const t = messages.scholarship;
  return (
    <>
      <Scene of="scholarship" />
      <Suspense fallback={<HoldingPage busy title={messages.plan.title} text={t.loading} />}>
        <Scholarship params={params} />
      </Suspense>
    </>
  );
}

const linkClass = "inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link";

/** A scholarship opens only from the student's own plan, or because they saved it from there: there is no page that lists or opens the others. */
async function Scholarship({ params }: Pick<PageProps<"/[lang]/s/[id]">, "params">) {
  const messages = await getMessages();
  const t = messages.scholarship;
  const { id } = await params;
  const db = await supabaseServer();
  const student = await currentUserId(db);
  const at = { db, serverKey: serverEnv().SERVER_RECORDS_KEY };
  const [profile, plan, rows] = student ? await Promise.all([loadProfile(db, student), loadPlan(at, student), loadSaved(db, student)]) : [null, null, []];
  const item = plan && withRecords(plan.items, plan.records).find((i) => i.id === id);
  const record = item?.record ?? (plan && (await savedOutsidePlan(at, rows.filter((r) => r.id === id), plan))[0]);
  if (!profile || !plan || !record) {
    return (
      <HoldingPage title={t.missing} text={t.missingText}>
        <Link href={plan ? `/plan/${student}` : "/start"} className={linkClass}>
          {plan ? t.back : messages.plan.start}
        </Link>
      </HoldingPage>
    );
  }

  const parts = item?.parts ?? scoreRecord(toMatchProfile(profile), record).parts;
  const today = karachiToday();
  const ctx = laneContextOn(plan.estimate, today);
  const lane = placeRecord(record, ctx);
  return (
    <main className="mx-auto max-w-3xl px-5 pt-6 pb-16 sm:px-6 sm:pt-10">
      <Link href={`/plan/${student}`} className={linkClass}>
        <ArrowLeft aria-hidden className="size-4" />
        {t.back}
      </Link>
      <h1 className="mt-3 text-h2">{record.name}</h1>
      <p className="mt-2 text-lead text-muted-foreground">
        {record.provider}, {record.country}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-3">
        <SaveButton kind="scholarship" id={record.id} name={record.name} saved={isSaved(rows, "scholarship", record.id)} />
      </div>
      {!item && <p className="mt-4 rounded-card bg-secondary p-5">{t.outside}</p>}

      <Deadline record={record} lane={lane} today={today} resultDate={plan.estimate.clock.resultDate} degree={plan.estimate.clock.hecReminder} />

      <Section id="todo" title={messages.todo.title}>
        <TodoList steps={todoSteps({ record, lane, ctx, readiness: readiness(record, profile.tests), degree: plan.estimate.clock.hecReminder }, messages)} saved={plan.todo} />
      </Section>

      <Section title={t.covers}>
        <ul className="divide-y rounded-card border bg-card">
          {COVERAGE_ITEMS.map((key) => {
            const value = record.coverage[key] ?? "not_stated";
            return (
              <li key={key} className="flex items-center gap-3 px-4 py-3">
                <CoverageIcon value={value} />
                <span className="grow first-letter:uppercase">{messages.chat.coverage[key]}</span>
                <span className="text-small text-muted-foreground">{t.coverageValues[value]}</span>
              </li>
            );
          })}
        </ul>
      </Section>

      {record.college_unitid && !plan.estimate.clock.hecReminder && (
        <Section title={messages.us.section}>
          <Suspense fallback={<p className="text-muted-foreground">{messages.us.asking}</p>}>
            <CollegeCostCard student={student as string} unitid={record.college_unitid} fields={profile.fields} />
          </Suspense>
        </Section>
      )}

      <Section title={t.ready}>
        <ul className="space-y-2.5">
          {readyLines(record, profile, parts, messages).map(({ text, ok }) => (
            <li key={text} className="flex gap-2.5">
              {ok === "yes" ? <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" /> : ok === "no" ? <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" /> : <CircleHelp aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
              {text}
            </li>
          ))}
        </ul>
      </Section>

      {item && (
        <Section title={t.why}>
          <ul className="list-disc space-y-1.5 pl-5 marker:text-horizon">
            {reasons(record, parts, messages).map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </Section>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-5">
        <OfficialLink href={record.official_url}>{t.official}</OfficialLink>
        <p className="text-small text-muted-foreground">{t.checked(formatDate(record.last_checked))}</p>
      </div>
    </main>
  );
}

/** GradBuddy's gap for a US college, short: its page has the costs, the fixes and the link out. */
async function CollegeCostCard({ student, unitid, fields }: { student: string; unitid: string; fields: PlanProfile["fields"] }) {
  const messages = await getMessages();
  const cost = await studentCost(await supabaseServer(), student, { unitid, fields, campusJob: false });
  if (!cost) return <p className="rounded-card bg-secondary p-5">{messages.us.unavailable}</p>;
  return (
    <div className="clock-card dark rounded-panel px-5 py-6 text-foreground sm:px-8">
      <GapFigure cost={cost} t={messages.us} />
      <div className="mt-5">
        <GapWords cost={cost} t={messages.us} />
      </div>
      <Link href={`/us/${unitid}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link">
        {messages.us.more}
        <ArrowRight aria-hidden className="size-4 shrink-0" />
      </Link>
    </div>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="rise mt-10">
      <h2 className="mb-4 text-h3">{title}</h2>
      {children}
    </section>
  );
}

async function Deadline({ record, lane, today, resultDate, degree }: { record: PlanRecord; lane: LaneResult; today: IsoDate; resultDate: IsoDate | null; /** The Master's path. */ degree: boolean }) {
  const messages = await getMessages();
  const t = messages.scholarship;
  const card = messages.plan.card;
  const rule = lane.placement === "next_cycle" ? null : ruleText(record.result_rule, messages, degree);
  const varies = lane.placement === "deadline_varies";
  const date = record.deadline && formatDate(record.deadline);
  return (
    <section aria-label={t.deadline} className="mt-6 rounded-card bg-secondary p-5">
      <p className="font-medium">{degree && lane.placement === "apply_after_result" ? messages.plan.degree.after.title : messages.plan.placements[lane.placement]}</p>
      {varies ? (
        <>
          <p>{card.varies}</p>
          {resultDate && <p>{(degree ? messages.plan.degree.card : card.result)(formatDate(resultDate))}</p>}
        </>
      ) : lane.placement === "next_cycle" ? (
        <>
          <p>{date && (record.deadline! < today ? card.lastDeadline(date) : card.thisDeadline(date))}</p>
          <p>{card.nextUnknown}</p>
          {record.deadline && record.deadline >= today && lane.papersBy && <p>{card.tooLate(formatDate(lane.papersBy))}</p>}
        </>
      ) : (
        <p className="font-mono">
          {date}, {card.daysLeft(daysBetween(today, record.deadline!)).toLowerCase()}
        </p>
      )}
      {rule && <p className="mt-1">{rule}</p>}
      {lane.ibccTight && lane.papersBy && <p className="mt-1 text-warning">{card.tight(formatDate(lane.papersBy))}</p>}
    </section>
  );
}

function CoverageIcon({ value }: { value: CoverageValue }) {
  if (value === "yes") return <Check aria-hidden className="size-5 text-success" />;
  if (value === "partly") return <Contrast aria-hidden className="size-5 text-link" />;
  if (value === "no") return <X aria-hidden className="size-5 text-destructive" />;
  return <CircleHelp aria-hidden className="size-5 text-muted-foreground" />;
}

/** The readiness gap: tests, marks, age, who it is open to and nationality, each as met, missing or to check. */
function readyLines(record: PlanRecord, profile: PlanProfile, parts: ScoreParts, messages: Messages): { text: string; ok: "yes" | "no" | "check" }[] {
  const t = messages.scholarship;
  const card = messages.plan.card;
  const lines: { text: string; ok: "yes" | "no" | "check" }[] = [];
  const tests = readiness(record, profile.tests);
  for (const { requirement, status } of tests) {
    if (status === "met") lines.push({ text: t.tests.met(requirement.text), ok: "yes" });
    else lines.push({ text: card.gap[status](requirement.text), ok: status === "maybe" ? "check" : "no" });
  }
  if (!record.tests_needed) lines.push({ text: t.tests.notStated, ok: "check" });
  else if (tests.length === 0) lines.push(/^none\b/i.test(record.tests_needed) ? { text: t.tests.none, ok: "yes" } : { text: t.tests.asWritten(record.tests_needed), ok: "check" });

  const min = record.min_pct;
  if (min === null) lines.push({ text: t.marks.none, ok: "check" });
  else if (profile.marks_pct !== null) lines.push(profile.marks_pct < min ? { text: t.marks.below(profile.marks_pct, min), ok: "no" } : { text: t.marks.met(profile.marks_pct, min), ok: "yes" });
  else if (parts.marks.check === "skipped_cgpa") lines.push({ text: t.marks.skipped_cgpa, ok: "check" });
  else lines.push({ text: t.marks[parts.marks.check === "skipped_no_estimate" ? "skipped_no_estimate" : "not_given"](min), ok: "check" });

  if (record.age_max) lines.push({ text: t.age(record.age_max), ok: "check" });
  if (record.groups_allowed && !/^any$/i.test(record.groups_allowed.trim())) lines.push({ text: card.openTo(record.groups_allowed), ok: "check" });
  if (!profile.is_pakistani) lines.push({ text: t.nationality, ok: "check" });
  return lines;
}

/** Why it was picked, from the matcher's score parts only. */
function reasons(record: PlanRecord, parts: ScoreParts, messages: Messages): string[] {
  const t = messages.scholarship;
  const covered = coveredList(record, "yes", messages);
  const out: string[] = [];
  if (fullyFunded(record)) out.push(t.reasons.fullFunding);
  else if (covered) out.push(t.reasons.someFunding(covered));
  if (parts.funding.budgetHelps) out.push(t.reasons.partFunding);
  if (parts.country.fit === "preferred") out.push(t.reasons.country(record.country));
  if (parts.country.fit === "no_preference") out.push(t.reasons.anyCountry);
  if (parts.field.fit === "match") out.push(t.reasons.field);
  if (parts.field.fit === "open") out.push(t.reasons.openField);
  if (parts.marks.headroom) out.push(t.reasons.marks(parts.marks.headroom));
  return out;
}
