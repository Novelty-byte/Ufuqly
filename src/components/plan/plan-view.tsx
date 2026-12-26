"use client";

import { ArrowRight } from "lucide-react";
import { Link } from "@/components/flight/link";
import { cn } from "cn";
import type { CalendarChoices } from "@/core/ics";
import { waitsForNextRound } from "@/core/lanes";
import type { HowSure } from "@/core/past-dates";
import { groupByLane, LANE_GROUPS, type PlanCompetition } from "@/core/plan";
import type { TodoDone } from "@/core/todo";
import { GooglePanel } from "@/components/google/google";
import { useMessages } from "@/messages/client/context";
import { CalendarPanel } from "./calendar-panel";
import { LaneNav } from "./lane-nav";
import { NextDeadlines } from "./next-deadlines";
import { RemindersPanel } from "./reminders";
import { ResultClockCard } from "./result-clock";
import { SwitchChip } from "./switch-chip";
import { useLanes, type PlanData } from "./use-lanes";

/** Cards shown in a lane before "Show all". */
const FIRST = 4;

const actionClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97";

/** The plan as the student sees it. The what-if, the filter and the calendar all run here, in the browser. */
export function PlanView({ plan, sure, base, own }: { plan: PlanData; sure: HowSure | null; /** The plan's address: each category has its own page under it. */ base: string; /** What only the student's own plan can do; null on the example plan. */ own: { more: PlanCompetition[]; choices: CalendarChoices; todo: TodoDone; shareUrl: string; reminderEmail: string | null; /** The Google address the plan is saved to. */ google: string | null } | null }) {
  const messages = useMessages();
  const t = messages.plan;
  const { today, clock, ctx, items, wait } = plan;
  const { late, free, toggleLate, toggleFree, degree, changes, shown, groups, card, lane, query } = useLanes(plan, own && own.todo);
  const saved = groupByLane(items, ctx);
  /** What the student can still apply to: a closed round has only its old deadline. */
  const ahead = ({ now, after }: typeof saved) => [...now, ...after].filter((p) => !waitsForNextRound(p.lane.placement)).map((p) => p.item);
  const deadlines = ahead(saved).flatMap((i) => i.record.deadline ?? []);

  const resultKind = clock.kind === "student_estimate" ? "student" : clock.target?.method === "announced" ? "announced" : "estimate";
  const calendar = {
    today,
    labels: degree ? { ...messages.calendar, result: degree.calendar } : messages.calendar,
    result: clock.resultDate ? { date: clock.resultDate, note: messages.calendar.resultNote[resultKind] } : null,
    scholarships: Object.values(saved)
      .flat()
      .map(({ item, lane }) => ({ ...item.record, placement: lane.placement, uploadBy: lane.uploadBy })),
    competitions: wait,
  };

  return (
    <main className="@container mx-auto max-w-6xl px-4 pt-8 pb-28 sm:px-6 sm:pt-12">
      <h1 className="mb-5 text-h2 sm:mb-7">{own ? t.title : messages.example.title}</h1>
      {!own && <p className="-mt-2 mb-5 max-w-prose text-muted-foreground sm:-mt-4 sm:mb-7">{messages.example.text}</p>}
      <ResultClockCard clock={clock} sure={sure} today={today} deadlines={deadlines} whatIf={{ on: late, toggle: toggleLate, changes }} />

      {own && (
        <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
          <a href={`https://wa.me/?text=${encodeURIComponent(t.share.text(own.shareUrl))}`} target="_blank" rel="noopener noreferrer" className={cn(actionClass, "bg-primary text-primary-foreground hover:bg-primary/85")}>
            {t.share.whatsapp}
          </a>
          <CalendarPanel plan={calendar} more={own.more} saved={own.choices} className={actionClass} />
          <RemindersPanel email={own.reminderEmail} className={actionClass} />
          <GooglePanel email={own.google} />
        </div>
      )}

      <NextDeadlines items={ahead(groups)} today={today} own={own !== null} />

      <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SwitchChip on={free} toggle={toggleFree}>
          {t.filter.label}
        </SwitchChip>
        <p role="status" className="text-small text-muted-foreground">
          {t.filter.count(shown.length)}
          {free && <span className="block">{t.filter.hint}</span>}
        </p>
      </div>

      <div className="mt-6">
        <LaneNav lanes={LANE_GROUPS.map((group) => ({ id: `lane-${group}`, title: lane(group).title, count: lane(group).count }))} />
        <ol className="lanes">
          {LANE_GROUPS.map((group) => {
            const { title, text, empty, count, cards } = lane(group);
            const all = count <= FIRST + 1;
            return (
              <li key={group} id={`lane-${group}`} data-lane={group} className="lane">
                <h2 tabIndex={-1} className="flex items-baseline outline-none gap-2 text-h3">
                  {title}
                  <span className="font-mono text-small tracking-normal text-muted-foreground">{count}</span>
                </h2>
                <p className="mt-1 mb-4 text-small text-muted-foreground">{text}</p>
                {count === 0 ? (
                  <p className="rounded-card border border-dashed px-4 py-5 text-small text-muted-foreground">{empty}</p>
                ) : (
                  <ul className="space-y-3">{cards(all ? undefined : FIRST)}</ul>
                )}
                {!all && (
                  <Link href={`${base}/${group}${query}`} aria-label={`${title}: ${t.lanes.more(count)}`} className={cn(actionClass, "mt-3 w-full bg-secondary text-small hover:bg-foreground/12")}>
                    {t.lanes.more(count)}
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {groups.varies.length > 0 && (
        <section data-lane="varies" aria-labelledby="varies" className="mt-12">
          <h2 id="varies" className="mb-4 text-h3">
            {t.lanes.varies.title}
          </h2>
          <ul className="grid gap-3 @2xl:grid-cols-3">{groups.varies.map((p) => card(p))}</ul>
        </section>
      )}

      {!own && (
        <Link href="/start" className={cn(actionClass, "mt-10 bg-primary text-primary-foreground hover:bg-primary/85")}>
          {messages.shared.start}
        </Link>
      )}

      <nav className="mt-10 flex flex-wrap gap-x-6">
        {[
          ["/compete", messages.compete.title],
          ["/check", messages.check.title],
          ["/settings", messages.settings.link],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
            {label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
