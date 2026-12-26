// Lane rules: which lane of the Funded Path each record goes in, given the Result Clock.
// Exactly the "Lane rules" table in UFUQLY_BUILD_NOTES.md section 1 (decided 7 Dec), plus the IBCC
// warning, "Result in hand", the "Deadline set by each university" group and the "+2 weeks" what-if.
// Since 27 December a closed round that needed the final result is told apart by the board's last real date.
import { addDays } from "./dates";
import { closedRound } from "./last-round";
import type { ResultClock } from "./result-clock";
import type { IsoDate, ResultRule, Stage } from "./types";

export const APPLY_LANES = ["apply_now", "apply_now_send_later", "apply_now_upload_by", "apply_after_result"] as const;
export type ApplyLane = (typeof APPLY_LANES)[number];
/** `next_after_result`: the round has closed, but this board's last real result was in time for it, so the next one is for after the result. */
export type Lane = ApplyLane | "next_after_result" | "next_cycle";
/** `deadline_varies` records never go in a lane: they show in their own group below the lanes. */
export type Placement = Lane | "deadline_varies";
/** Nothing to apply to yet: the round has closed, or the student can't make it. */
export const waitsForNextRound = (p: Placement): boolean => p === "next_after_result" || p === "next_cycle";

/** For `upload_by`, the result must be out at least this many days before the upload date. */
export const UPLOAD_MARGIN_DAYS = 14;
/** The what-if toggle's one option: "+2 weeks". */
export const WHAT_IF_DAYS = 14;

export type LaneRecord = { id: string; result_rule: ResultRule; deadline: IsoDate | null; deadline_varies: boolean };

export type LaneContext = {
  today: IsoDate;
  /** The Result Clock date (null when there is no estimate yet). */
  resultDate: IsoDate | null;
  /** Finished Class 12 / A-levels: every result rule is already met. */
  inHand: boolean;
  /** Class 11 / AS year: `part1_ok` counts only from her estimated Part I result date. */
  firstYear: boolean;
  part1ResultDate: IsoDate | null;
  isPakistani: boolean;
  papersReadyTo: IsoDate | null;
  /** The board's newest real result date, for a student whose papers go through IBCC. */
  lastResult?: IsoDate;
};

export type LaneResult = {
  id: string;
  placement: Placement;
  /** The upload date of an `upload_by` rule. */
  uploadBy: IsoDate | null;
  /** "Tight: your IBCC-attested papers may not be ready by this date". The record keeps its lane. */
  ibccTight: boolean;
};

export function laneContext(clock: ResultClock, profile: { stage: Stage; isPakistani: boolean }, today: IsoDate): LaneContext {
  return {
    today,
    resultDate: clock.resultDate,
    inHand: clock.kind === "in_hand",
    firstYear: profile.stage === "class_11",
    part1ResultDate: clock.milestone?.resultDate ?? null,
    isPakistani: profile.isPakistani,
    papersReadyTo: clock.papersReadyTo,
  };
}

export function uploadDate(rule: ResultRule): IsoDate | null {
  return rule.startsWith("upload_by:") ? rule.slice("upload_by:".length) : null;
}

function lane(record: LaneRecord, ctx: LaneContext, uploadBy: IsoDate | null): Lane {
  const { deadline } = record;
  // A deadline today still counts: the student can apply today. A passed deadline is Next cycle, unless the
  // board's last real result was in time for it (the card shows the last deadline; next year's date is never estimated).
  if (deadline === null || deadline < ctx.today) {
    const last = closedRound(record, ctx.lastResult, ctx.today);
    return last === "ready" || last === "tight" ? "next_after_result" : "next_cycle";
  }
  if (ctx.inHand) return "apply_now";

  const rule = record.result_rule;
  if (rule === "part1_ok") {
    if (!ctx.firstYear) return "apply_now";
    return ctx.part1ResultDate !== null && ctx.part1ResultDate < deadline ? "apply_now" : "next_cycle";
  }
  if (rule === "provisional_ok") return "apply_now_send_later";
  if (uploadBy !== null) {
    return ctx.resultDate !== null && addDays(ctx.resultDate, UPLOAD_MARGIN_DAYS) <= uploadBy ? "apply_now_upload_by" : "next_cycle";
  }
  if (rule === "final_required") {
    return ctx.resultDate !== null && ctx.resultDate < deadline ? "apply_after_result" : "next_cycle";
  }
  return "next_cycle";
}

export function placeRecord(record: LaneRecord, ctx: LaneContext): LaneResult {
  const uploadBy = uploadDate(record.result_rule);
  if (record.deadline_varies) return { id: record.id, placement: "deadline_varies", uploadBy, ibccTight: false };

  const placement = lane(record, ctx, uploadBy);
  const dueBy = uploadBy ?? record.deadline;
  const ibccTight =
    !waitsForNextRound(placement) && ctx.isPakistani && ctx.papersReadyTo !== null && dueBy !== null && ctx.papersReadyTo > dueBy;
  return { id: record.id, placement, uploadBy, ibccTight };
}

export function placeRecords(records: readonly LaneRecord[], ctx: LaneContext): LaneResult[] {
  return records.map((r) => placeRecord(r, ctx));
}

/** The same student with every result date some days later. */
export function lateContext(ctx: LaneContext, days: number = WHAT_IF_DAYS): LaneContext {
  const shift = (d: IsoDate | null) => (d === null ? null : addDays(d, days));
  return { ...ctx, resultDate: shift(ctx.resultDate), part1ResultDate: shift(ctx.part1ResultDate), papersReadyTo: shift(ctx.papersReadyTo), lastResult: ctx.lastResult && addDays(ctx.lastResult, days) };
}

/** Extra 1, "What if my result is late?": the same rules with every result date 2 weeks later. */
export function whatIfLate(records: readonly LaneRecord[], ctx: LaneContext, days: number = WHAT_IF_DAYS) {
  const late = lateContext(ctx, days);
  const before = placeRecords(records, ctx);
  const after = placeRecords(records, late);
  const changes = after
    .map((a, i) => ({ id: a.id, from: before[i].placement, to: a.placement }))
    .filter((c) => c.from !== c.to);
  return { placements: after, changes };
}
