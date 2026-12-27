// Lane rules: which lane of the Funded Path each record goes in, given the Result Clock.
// Exactly the "Lane rules" table in UFUQLY_BUILD_NOTES.md section 1 (decided 7 Dec), plus the IBCC
// warning, "Result in hand", the "Deadline set by each university" group and the "+2 weeks" what-if.
// Since 27 December an application sent before the result also needs its final papers by the end of September.
import { addDays, yearOf } from "./dates";
import { PAPERWORK_DAYS, type ResultClock } from "./result-clock";
import type { IsoDate, ResultRule, Stage } from "./types";

export const APPLY_LANES = ["apply_now", "apply_now_send_later", "apply_now_upload_by", "apply_after_result"] as const;
export type ApplyLane = (typeof APPLY_LANES)[number];
/** `next_cycle`: the round has closed, or this board's result comes too late for it. */
export type Lane = ApplyLane | "next_cycle";
/** `deadline_varies` records never go in a lane: they show in their own group below the lanes. */
export type Placement = Lane | "deadline_varies";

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
};

export type LaneResult = {
  id: string;
  placement: Placement;
  /** The upload date of an `upload_by` rule. */
  uploadBy: IsoDate | null;
  /** The day the student's final papers have to be ready for this round. */
  papersBy: IsoDate | null;
  /** "Tight: your IBCC-attested papers may not be ready by" that day. The record keeps its lane. */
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

/**
 * The day the final papers have to be ready. Most students leave Pakistan in September, so that is the end of
 * September when the page gives no date of its own; a deadline from October on is for the September after it.
 * A scholarship that lets students arrive later carries its own date, as `upload_by`.
 */
function papersDue(rule: ResultRule, deadline: IsoDate | null, uploadBy: IsoDate | null): IsoDate | null {
  if (uploadBy || !deadline || rule === "final_required") return uploadBy ?? deadline;
  return `${yearOf(deadline) + (deadline.slice(5) >= "10-01" ? 1 : 0)}-09-30`;
}

function lane(record: LaneRecord, ctx: LaneContext, uploadBy: IsoDate | null, papersBy: IsoDate | null): Lane {
  const { deadline } = record;
  // A deadline today still counts: the student can apply today. A passed deadline is Next cycle for
  // every rule (the card shows the last deadline; next year's date is never estimated).
  if (deadline === null || deadline < ctx.today) return "next_cycle";
  if (ctx.inHand) return "apply_now";

  const rule = record.result_rule;
  if (rule === "part1_ok" || rule === "provisional_ok") {
    // the result and the quickest IBCC attestation; without IBCC (a degree, another nationality) the result alone
    const ready = ctx.resultDate && (ctx.papersReadyTo ? addDays(ctx.resultDate, PAPERWORK_DAYS.from) : ctx.resultDate);
    if (ready && papersBy && ready > papersBy) return "next_cycle";
    if (rule === "provisional_ok") return "apply_now_send_later";
    if (!ctx.firstYear) return "apply_now";
    return ctx.part1ResultDate !== null && ctx.part1ResultDate < deadline ? "apply_now" : "next_cycle";
  }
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
  if (record.deadline_varies) return { id: record.id, placement: "deadline_varies", uploadBy, papersBy: null, ibccTight: false };

  const papersBy = papersDue(record.result_rule, record.deadline, uploadBy);
  const placement = lane(record, ctx, uploadBy, papersBy);
  const ibccTight =
    placement !== "next_cycle" && ctx.isPakistani && ctx.papersReadyTo !== null && papersBy !== null && ctx.papersReadyTo > papersBy;
  return { id: record.id, placement, uploadBy, papersBy, ibccTight };
}

export function placeRecords(records: readonly LaneRecord[], ctx: LaneContext): LaneResult[] {
  return records.map((r) => placeRecord(r, ctx));
}

/** The same student with every result date some days later. */
export function lateContext(ctx: LaneContext, days: number = WHAT_IF_DAYS): LaneContext {
  const shift = (d: IsoDate | null) => (d === null ? null : addDays(d, days));
  return { ...ctx, resultDate: shift(ctx.resultDate), part1ResultDate: shift(ctx.part1ResultDate), papersReadyTo: shift(ctx.papersReadyTo) };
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
