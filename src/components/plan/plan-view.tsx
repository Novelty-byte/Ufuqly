"use client";

import { Check } from "lucide-react";
import { Link } from "@/components/flight/link";
import { useState } from "react";
import { cn } from "cn";
import type { CalendarChoices } from "@/core/ics";
import { lateContext, whatIfLate, type LaneContext, type Placement } from "@/core/lanes";
import { groupByLane, LANE_GROUPS, WAIT_PER_CARD, type LaneGroup, type PlanCompetition, type Placed } from "@/core/plan";
import type { ResultClock } from "@/core/result-clock";
import type { IsoDate } from "@/core/types";
import { todoCount, todoSteps, type TodoDone } from "@/core/todo";
import { useMessages } from "@/messages/client/context";
import { CalendarPanel } from "./calendar-panel";
import { LaneNav } from "./lane-nav";
import { NextDeadlines } from "./next-deadlines";
import { PlanCard, type PlanItem } from "./plan-card";
import { RemindersPanel } from "./reminders";
import { ResultClockCard } from "./result-clock";

/** Cards shown in a lane before "Show all". */
const FIRST = 4;

const actionClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97";

/** The plan as the student sees it. The what-if, the filter and the calendar all run here, in the browser. */
export function PlanView({ today, clock, ctx, items, wait, own }: { today: IsoDate; clock: ResultClock; ctx: LaneContext; items: PlanItem[]; wait: PlanCompetition[]; /** What only the student's own plan can do; null on the example plan. */ own: { more: PlanCompetition[]; choices: CalendarChoices; todo: TodoDone; shareUrl: string; reminderEmail: string | null } | null }) {
  const messages = useMessages();
  const t = messages.plan;
  const [late, setLate] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [open, setOpen] = useState<Partial<Record<LaneGroup, boolean>>>({});

  const saved = groupByLane(items, ctx);
  const degree = clock.hecReminder ? t.degree : null; // the Master's path
  const placement = (p: Placement) => (degree && p === "apply_after_result" ? degree.after.title : t.placements[p]);
  const lateCtx = lateContext(ctx);
  const names = new Map(items.map((i) => [i.record.id, i.record.name]));
  const changes = whatIfLate(items.map((i) => i.record), ctx).changes.map((c) => ({ id: c.id, name: names.get(c.id) ?? "", from: placement(c.from), to: placement(c.to) }));
  const shown = items.filter((i) => !freeOnly || i.free);
  const groups = groupByLane(shown, late ? lateCtx : ctx);
  const movedFrom = new Map(late ? changes.map((c) => [c.id, c.from]) : []);
  const deadlines = [...saved.now, ...saved.after].flatMap((p) => p.item.record.deadline ?? []);

  const titleOf = (group: LaneGroup) => (group === "after" && degree ? degree.after.title : t.lanes[group].title);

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

  const card = ({ item, lane }: Placed<PlanItem>, competitions?: PlanCompetition[]) => (
    <li key={item.record.id} className="rise">
      <PlanCard item={item} lane={lane} today={today} resultDate={late ? lateCtx.resultDate : ctx.resultDate} wait={competitions} movedFrom={movedFrom.get(item.record.id)} degree={degree !== null} own={own !== null} todo={own ? todoCount(todoSteps({ record: item.record, lane, ctx: late ? lateCtx : ctx, readiness: item.readiness, degree: degree !== null }, messages), own.todo) : undefined} lastResult={clock.papersReadyTo ? clock.target?.lastResult : undefined} />
    </li>
  );

  return (
    <main className="@container mx-auto max-w-6xl px-4 pt-8 pb-28 sm:px-6 sm:pt-12">
      <h1 className="mb-5 text-h2 sm:mb-7">{own ? t.title : messages.example.title}</h1>
      {!own && <p className="-mt-2 mb-5 max-w-prose text-muted-foreground sm:-mt-4 sm:mb-7">{messages.example.text}</p>}
      <ResultClockCard clock={clock} today={today} deadlines={deadlines} whatIf={{ on: late, toggle: () => setLate(!late), changes }} />

      {own && (
        <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
          <a href={`https://wa.me/?text=${encodeURIComponent(t.share.text(own.shareUrl))}`} target="_blank" rel="noopener noreferrer" className={cn(actionClass, "bg-primary text-primary-foreground hover:bg-primary/85")}>
            {t.share.whatsapp}
          </a>
          <CalendarPanel plan={calendar} more={own.more} saved={own.choices} className={actionClass} />
          <RemindersPanel email={own.reminderEmail} className={actionClass} />
        </div>
      )}

      <NextDeadlines items={[...groups.now, ...groups.after].map((p) => p.item)} today={today} />

      <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          aria-pressed={freeOnly}
          onClick={() => setFreeOnly(!freeOnly)}
          className={cn(
            "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) active:scale-97",
            freeOnly ? "border-transparent bg-primary text-primary-foreground hover:bg-primary/85" : "bg-card hover:border-link",
          )}
        >
          {freeOnly && <Check aria-hidden className="size-4" />}
          {t.filter.label}
        </button>
        <p role="status" className="text-small text-muted-foreground">
          {t.filter.count(shown.length)}
          {freeOnly && <span className="block">{t.filter.hint}</span>}
        </p>
      </div>

      <div className="mt-6">
        <LaneNav lanes={LANE_GROUPS.map((group) => ({ id: `lane-${group}`, title: titleOf(group), count: groups[group].length }))} />
        <ol className="lanes">
          {LANE_GROUPS.map((group) => {
            // cards the what-if moved here come first, so none hides under "Show all"
            const placed = groups[group].toSorted((a, b) => Number(movedFrom.has(b.item.record.id)) - Number(movedFrom.has(a.item.record.id)));
            const all = open[group] || placed.length <= FIRST + 1;
            const text = group === "now" && ctx.inHand ? (degree ?? t.lanes).now.inHand : group === "next" ? t.lanes.next.text : (degree ?? t.lanes)[group].text;
            return (
              <li key={group} id={`lane-${group}`} data-lane={group} className="lane">
                <h2 tabIndex={-1} className="flex items-baseline outline-none gap-2 text-h3">
                  {titleOf(group)}
                  <span className="font-mono text-small tracking-normal text-muted-foreground">{placed.length}</span>
                </h2>
                <p className="mt-1 mb-4 text-small text-muted-foreground">{text}</p>
                {placed.length === 0 ? (
                  <p className="rounded-card border border-dashed px-4 py-5 text-small text-muted-foreground">{freeOnly ? t.lanes.emptyFiltered : group === "after" ? t.lanes.emptyAfter : t.lanes.empty}</p>
                ) : (
                  <ul className="space-y-3">{(all ? placed : placed.slice(0, FIRST)).map((p, i) => card(p, group === "next" ? wait.slice(i * WAIT_PER_CARD, (i + 1) * WAIT_PER_CARD) : undefined))}</ul>
                )}
                {!all && (
                  <button type="button" onClick={() => setOpen({ ...open, [group]: true })} className={cn(actionClass, "mt-3 w-full bg-secondary text-small hover:bg-foreground/12")}>
                    {t.lanes.more(placed.length)}
                  </button>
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
