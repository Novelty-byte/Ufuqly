"use client";

import { useState } from "react";
import { lateContext, whatIfLate, type LaneContext, type Placement } from "@/core/lanes";
import { groupByLane, WAIT_PER_CARD, type LaneGroup, type PlanCompetition, type Placed } from "@/core/plan";
import type { ResultClock } from "@/core/result-clock";
import { todoCount, todoSteps, type TodoDone } from "@/core/todo";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import { PlanCard, type PlanItem } from "./plan-card";

export type PlanData = { today: IsoDate; clock: ResultClock; ctx: LaneContext; items: PlanItem[]; wait: PlanCompetition[] };
/** The two switches of a plan. In an address: `?late=1&free=1`. */
export type LaneSwitches = { late: boolean; free: boolean };

/** The plan's categories with their cards, for the whole plan and for one category's own page. `todo` is null on the example plan. */
export function useLanes({ today, clock, ctx, items, wait }: PlanData, todo: TodoDone | null, start: LaneSwitches = { late: false, free: false }) {
  const messages = useMessages();
  const t = messages.plan;
  const [late, setLate] = useState(start.late);
  const [free, setFree] = useState(start.free);

  const degree = clock.hecReminder ? t.degree : null; // the Master's path
  const placement = (p: Placement) => (degree && p === "apply_after_result" ? degree.after.title : t.placements[p]);
  const now = late ? lateContext(ctx) : ctx;
  const names = new Map(items.map((i) => [i.record.id, i.record.name]));
  const changes = whatIfLate(items.map((i) => i.record), ctx).changes.map((c) => ({ id: c.id, name: names.get(c.id) ?? "", from: placement(c.from), to: placement(c.to) }));
  const shown = items.filter((i) => !free || i.free);
  const groups = groupByLane(shown, now);
  /** Rounds that are open, but not for this student's result. */
  const tooLate = groups.next.some(({ item }) => (item.record.deadline ?? "") >= today);
  const movedFrom = new Map(late ? changes.map((c) => [c.id, c.from]) : []);

  const card = ({ item, lane }: Placed<PlanItem>, competitions?: PlanCompetition[]) => (
    <li key={item.record.id} className="rise">
      <PlanCard item={item} lane={lane} today={today} resultDate={now.resultDate} wait={competitions} movedFrom={movedFrom.get(item.record.id)} degree={degree !== null} own={todo !== null} todo={todo ? todoCount(todoSteps({ record: item.record, lane, ctx: now, readiness: item.readiness, degree: degree !== null }, messages), todo) : undefined} lastResult={clock.papersReadyTo ? clock.target?.lastResult : undefined} />
    </li>
  );

  /** One category's words and cards. */
  const lane = (group: LaneGroup) => {
    // cards the what-if moved here come first, so none hides under "Show all"
    const placed = groups[group].toSorted((a, b) => Number(movedFrom.has(b.item.record.id)) - Number(movedFrom.has(a.item.record.id)));
    return {
      title: group === "after" && degree ? degree.after.title : t.lanes[group].title,
      text: group === "now" && ctx.inHand ? (degree ?? t.lanes).now.inHand : group === "next" ? t.lanes.next.text : (degree ?? t.lanes)[group].text,
      empty: free ? t.lanes.emptyFiltered : group === "after" ? t.lanes.emptyAfter : group === "now" && tooLate ? t.lanes.emptyNow : t.lanes.empty,
      count: placed.length,
      cards: (first = placed.length) => placed.slice(0, first).map((p, i) => card(p, group === "next" ? wait.slice(i * WAIT_PER_CARD, (i + 1) * WAIT_PER_CARD) : undefined)),
    };
  };

  /** The switches as they are now, for a link to one category's page. */
  const query = new URLSearchParams([...(late ? [["late", "1"]] : []), ...(free ? [["free", "1"]] : [])]).toString();

  return { late, free, toggleLate: () => setLate(!late), toggleFree: () => setFree(!free), degree, changes, shown, groups, card, lane, query: query && `?${query}` };
}
