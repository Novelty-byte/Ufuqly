// The to-do list of one scholarship, worked back from its deadline (UFUQLY_FEATURE_PLAN.md, feature 3).
// Every step comes from the record, the Result Clock or the student's tests. What the record doesn't say isn't
// shown: the list ends by sending the student to the official page. What can be done today comes first.
import type { Messages } from "@/messages/en";
import { formatDate } from "./chat/format";
import { addDays, byDate } from "./dates";
import { waitsForNextRound, type LaneContext, type LaneResult } from "./lanes";
import type { PlanRecord, Readiness } from "./plan";
import { PAPERWORK_DAYS } from "./result-clock";
import type { IsoDate } from "./types";

/** `key` is what the tick is saved under. The result and the attested papers are the same for every scholarship, so one tick counts for all. */
export type TodoStep = { key: string; title: string; note: string | null };
export type TodoDone = Readonly<Record<string, true>>;

export const TODO_KEY = /^(result|part1|papers|(apply|upload|next):[0-9a-f-]{36}|test:[0-9a-f-]{36}:[a-z_]{1,60})$/;

type TodoInput = {
  record: Pick<PlanRecord, "id" | "result_rule" | "deadline" | "tests_needed">;
  lane: LaneResult;
  ctx: LaneContext;
  readiness: readonly Readiness[];
  /** The Master's path: a degree and HEC, not a board result and IBCC. */
  degree: boolean;
};

/** The paperwork's note, and the day to start it. `due` is null when there is no date to be ready for. */
function papers(t: Messages["todo"]["papers"], ctx: LaneContext, due: IsoDate | null): { note: string; on: IsoDate | null } {
  const canStart = ctx.inHand ? ctx.today : ctx.resultDate;
  if (!due || !canStart) return { note: ctx.inHand ? t.now : t.whenResult, on: canStart };
  const startBy = addDays(due, -PAPERWORK_DAYS.to);
  if (startBy >= canStart) return { note: t.by(formatDate(startBy)), on: startBy };
  const soonest = addDays(canStart, PAPERWORK_DAYS.from);
  return { note: soonest <= due ? t.tight(ctx.inHand, formatDate(due)) : t.late(ctx.inHand, formatDate(soonest), formatDate(due)), on: canStart };
}

export function todoSteps({ record, lane, ctx, readiness, degree }: TodoInput, messages: Messages): TodoStep[] {
  const t = messages.todo;
  const { id, deadline, result_rule: rule } = record;
  const closed = waitsForNextRound(lane.placement);
  const varies = lane.placement === "deadline_varies";
  const open = !closed && !varies && deadline !== null;
  const steps: (TodoStep & { on: IsoDate | null })[] = [];
  const add = (key: string, title: string, note: string | null, on: IsoDate | null) => {
    if (!steps.some((s) => s.key === key)) steps.push({ key, title, note, on });
  };

  for (const { requirement, status } of readiness) {
    if (status !== "met") add(`test:${id}:${requirement.anyOf.map((a) => a.test).join("_")}`, t.test[status](requirement.text), open ? t.testBy(formatDate(deadline)) : null, ctx.today);
  }
  if (record.tests_needed && readiness.length === 0 && !/^none\b/i.test(record.tests_needed)) {
    add(`test:${id}:other`, t.test.asWritten(record.tests_needed), open ? t.testBy(formatDate(deadline)) : null, ctx.today);
  }

  // `part1_ok` needs no new result, except the Part I result of a student still in Class 11
  const part1 = rule === "part1_ok";
  if (!ctx.inHand && (!part1 || ctx.firstYear)) {
    const date = part1 ? ctx.part1ResultDate : ctx.resultDate;
    const missed = closed && deadline !== null && deadline >= ctx.today;
    const note = date && (missed ? t.result.tooLate(formatDate(date), formatDate(lane.uploadBy ?? deadline)) : rule === "provisional_ok" && !closed ? t.result.sendLater(formatDate(date)) : t.result.expected(formatDate(date)));
    add(part1 ? "part1" : "result", part1 ? t.result.part1 : degree ? t.result.degree : t.result.board, note, date);
  }

  if (degree) add("papers", t.papers.hec, null, ctx.inHand ? ctx.today : ctx.resultDate);
  else if (ctx.isPakistani) {
    // before the final result there are no final papers: rules that let the student apply without it don't wait for them
    const early = open && !ctx.inHand && (part1 || rule === "provisional_ok");
    const { note, on } = papers(t.papers, ctx, open && !early ? (lane.uploadBy ?? deadline) : null);
    add("papers", t.papers.title, early ? t.papers.after : note, on);
  }

  if (closed) add(`next:${id}`, t.next.title, t.next.note, null);
  else add(`apply:${id}`, t.apply, varies ? messages.plan.card.varies : deadline && t.by(formatDate(deadline)), varies ? null : deadline);
  if (open && lane.uploadBy && !ctx.inHand) add(`upload:${id}`, degree ? t.upload.degree : t.upload.board, t.by(formatDate(lane.uploadBy)), lane.uploadBy);

  // in date order; steps without a date keep their place at the end
  return steps.sort((a, b) => byDate(a.on ?? "9999", b.on ?? "9999")).map(({ key, title, note }) => ({ key, title, note }));
}

/** The ticks with one more, or one fewer. */
export const withTick = (done: TodoDone, key: string, on: boolean): TodoDone => {
  const others = Object.fromEntries(Object.entries(done).filter(([k]) => k !== key));
  return on ? { ...others, [key]: true } : others;
};

export type TodoCount = { done: number; total: number };
export const todoCount = (steps: readonly TodoStep[], done: TodoDone): TodoCount => ({ done: steps.filter((s) => done[s.key]).length, total: steps.length });
