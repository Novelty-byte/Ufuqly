// The Funded Path plan: what is saved for a student, and what is worked out from it each time it is shown.
// Saved: the shortlist's ids with their score parts, and the Result Clock. The lanes are worked out again
// on every view, from the records as they are now and today's date, so a passed deadline always moves.
import { laneContext, placeRecord, waitsForNextRound, type LaneContext, type LaneResult, type Placement } from "./lanes";
import { matchScholarships, type MatchProfile, type MatchRecord, type ScoreParts } from "./matcher";
import { parseTests, testStatus, type FieldKey, type StudentTests, type TestRequirement, type TestStatus } from "./requirements";
import { isALevelBoard, resultClock, type ResultClock } from "./result-clock";
import { ageFits, fitScore, fitsOf, isHackathon } from "./compete";
import { byDate } from "./dates";
import type { BoardResultRow, Confidence, IsoDate, MarksBasis, Stage, StudentGroup } from "./types";

/** The `profiles` columns a plan is built from. */
export type PlanProfile = {
  board: string | null;
  student_group: StudentGroup | null;
  stage: Stage;
  marks_basis: MarksBasis | null;
  marks_pct: number | null;
  is_pakistani: boolean;
  birth_year: number | null;
  expected_result_month: IsoDate | null;
  budget_pkr: number | null;
  countries: string[];
  fields: FieldKey[];
  tests: StudentTests;
};

export type PlanRecord = MatchRecord & { provider: string; official_url: string; free_to_apply: boolean | null; last_checked: IsoDate; /** IPEDS id, on US records only. */ college_unitid: string | null };

/** One entry of `plans.items`. The parts are kept so "why this was picked" is built from them. */
export type SavedItem = { id: string; score: number; parts: ScoreParts };
/** `plans.result_estimate`. */
export type SavedEstimate = { clock: ResultClock; lanes: Omit<LaneContext, "today" | "lastResult"> };

/** What a saved plan's lanes are worked out from on this day. */
export const laneContextOn = ({ clock, lanes }: SavedEstimate, today: IsoDate): LaneContext => ({ ...lanes, today, lastResult: clock.papersReadyTo ? clock.target?.lastResult : undefined });

/** "Deadline set by each university" shows at most this many cards. */
export const VARIES_MAX = 3;

export function toMatchProfile(p: PlanProfile): MatchProfile {
  return {
    stage: p.stage,
    group: p.student_group,
    aLevel: isALevelBoard(p.board),
    isPakistani: p.is_pakistani,
    birthYear: p.birth_year,
    marksPct: p.marks_pct,
    marksBasis: p.marks_basis,
    budgetPkr: p.budget_pkr,
    countries: p.countries,
    fields: p.fields,
    tests: p.tests,
  };
}

export function buildPlan(
  profile: PlanProfile,
  candidates: readonly PlanRecord[],
  history: readonly BoardResultRow[],
  today: IsoDate,
): { items: SavedItem[]; result_estimate: SavedEstimate; confidence: Confidence | null } {
  const clock = resultClock({
    board: profile.board,
    stage: profile.stage,
    group: profile.student_group,
    isPakistani: profile.is_pakistani,
    expectedResultMonth: profile.expected_result_month,
    history,
    today,
  });
  let varies = 0;
  const items = matchScholarships(toMatchProfile(profile), candidates, today)
    .filter((m) => !m.record.deadline_varies || ++varies <= VARIES_MAX)
    .map(({ record, score, parts }) => ({ id: record.id, score, parts }));
  const lanes: Partial<LaneContext> = laneContext(clock, { stage: profile.stage, isPakistani: profile.is_pakistani }, today);
  delete lanes.today;
  return { items, result_estimate: { clock, lanes: lanes as SavedEstimate["lanes"] }, confidence: clock.confidence };
}

// ---------- The three lanes of the timeline ----------

export const LANE_GROUPS = ["now", "after", "next"] as const;
export type LaneGroup = (typeof LANE_GROUPS)[number];
export const isLaneGroup = (name: string): name is LaneGroup => (LANE_GROUPS as readonly string[]).includes(name);

/** The timeline's lane for a placement; null for "Deadline set by each university", which has its own group. */
export function laneGroup(placement: Placement): LaneGroup | null {
  if (placement === "deadline_varies") return null;
  if (placement === "apply_after_result" || placement === "next_after_result") return "after";
  return placement === "next_cycle" ? "next" : "now";
}

export type Placed<T> = { item: T; lane: LaneResult };

/**
 * Items by lane. Where the student can apply, the countries they chose come first, then the soonest
 * deadline; elsewhere the best score comes first.
 */
export function groupByLane<T extends SavedItem & { record: PlanRecord }>(items: readonly T[], ctx: LaneContext): Record<LaneGroup | "varies", Placed<T>[]> {
  const groups: Record<LaneGroup | "varies", Placed<T>[]> = { now: [], after: [], next: [], varies: [] };
  for (const item of items) {
    const lane = placeRecord(item.record, ctx);
    groups[laneGroup(lane.placement) ?? "varies"].push({ item, lane });
  }
  const byScore = (a: Placed<T>, b: Placed<T>) => b.item.score - a.item.score || a.item.record.name.localeCompare(b.item.record.name);
  const elsewhere = (p: Placed<T>) => Number(p.item.parts.country.fit === "other");
  const byDeadline = (a: Placed<T>, b: Placed<T>) => elsewhere(a) - elsewhere(b) || byDate(a.item.record.deadline ?? "", b.item.record.deadline ?? "") || byScore(a, b);
  groups.now.sort(byDeadline);
  groups.after.sort((a, b) => Number(waitsForNextRound(a.lane.placement)) - Number(waitsForNextRound(b.lane.placement)) || byDeadline(a, b));
  groups.next.sort(byScore);
  groups.varies.sort(byScore).splice(VARIES_MAX);
  return groups;
}

// ---------- Readiness and extra 7, "No upfront cost" ----------

export type Readiness = { requirement: TestRequirement; status: TestStatus };

export function readiness(record: Pick<PlanRecord, "tests_needed">, tests: StudentTests): Readiness[] {
  return parseTests(record.tests_needed).map((requirement) => ({ requirement, status: testStatus(requirement, tests) }));
}

/** The plan's items as its cards show them. */
export const planCards = (items: readonly SavedItem[], records: readonly PlanRecord[], tests: StudentTests) =>
  withRecords(items, records).map((item) => ({ ...item, readiness: readiness(item.record, tests), free: noUpfrontCost(item.record, tests) }));

/** Free to apply, and no test to pay for: "none", or only tests the student already has. "Not stated" doesn't count. */
export function noUpfrontCost(record: Pick<PlanRecord, "free_to_apply" | "tests_needed">, tests: StudentTests): boolean {
  if (record.free_to_apply !== true || !record.tests_needed) return false;
  const parts = record.tests_needed.split(";").map((p) => p.trim()).filter(Boolean);
  return (
    parts.length > 0 &&
    parts.every((part) => {
      if (/^(none|no test|not required)\b/i.test(part)) return true;
      const found = readiness({ tests_needed: part }, tests);
      return found.length > 0 && found.every((f) => f.status === "met");
    })
  );
}

// ---------- Extra 8, "While you wait" ----------

export type PlanCompetition = {
  id: string;
  name: string;
  tier: string;
  subject: string | null;
  /** Who can enter, as written: "Class 9-12", "Ages 13-18". */
  classes: string | null;
  max_age: number | null;
  deadline: IsoDate;
  official_url: string;
};

const SCHOOL_CLASS: Partial<Record<Stage, number>> = { class_11: 11, class_12: 12 };

/** Can this student enter? Text that names no class, no age and not everyone counts as no. */
export function canEnter(c: PlanCompetition, student: Pick<PlanProfile, "stage" | "birth_year">): boolean {
  const text = c.classes ?? "";
  const schoolClass = SCHOOL_CLASS[student.stage] ?? null;
  if (!ageFits(c.classes, c.max_age, c.deadline, student.birth_year)) return false;
  const classes = /\bclass(?:es)? (\d+)\s*(?:-|–|to)\s*(\d+)/i.exec(text);
  if (classes) return schoolClass !== null && schoolClass >= Number(classes[1]) && schoolClass <= Number(classes[2]);
  if (/\bages?\b/i.test(text) && !/^all classes\b/i.test(text)) return schoolClass !== null || student.birth_year !== null;
  if (/^all$/i.test(text)) return true;
  return schoolClass !== null && /^all classes\b|\bpre-college\b|\bhigh school\b/i.test(text);
}

export const WAIT_PER_CARD = 2;
/** Only the first Next cycle cards get competitions, each its own two, so none is shown twice. */
export const WAIT_CARDS = 3;

/** What the choice of competitions needs from the profile. */
export type WaitProfile = Pick<PlanProfile, "stage" | "birth_year" | "student_group" | "fields">;

const fitsFor = (profile: WaitProfile) => (c: PlanCompetition) => fitsOf(c, { group: profile.student_group, fields: profile.fields });

/** What the student can still enter: their fields and group first, then the tier, then the deadline. Hackathons only if they fit. */
function stillOpen(all: readonly PlanCompetition[], profile: WaitProfile, today: IsoDate): PlanCompetition[] {
  const fits = fitsFor(profile);
  const rank = (c: PlanCompetition) => [-fitScore(fits(c), profile.student_group), "SABC".indexOf(c.tier)];
  return all
    .filter((c) => c.deadline >= today && canEnter(c, profile) && (!isHackathon(c) || fits(c).length > 0))
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1] || byDate(a.deadline, b.deadline));
}

/** The competitions for the Next cycle cards. */
export const whileYouWait = (all: readonly PlanCompetition[], profile: WaitProfile, today: IsoDate): PlanCompetition[] => stillOpen(all, profile, today).slice(0, WAIT_PER_CARD * WAIT_CARDS);

/** The others that fit the student, which they can add to their calendar. */
export const moreToAdd = (all: readonly PlanCompetition[], profile: WaitProfile, today: IsoDate): PlanCompetition[] =>
  stillOpen(all, profile, today)
    .slice(WAIT_PER_CARD * WAIT_CARDS)
    .filter((c) => fitsFor(profile)(c).length > 0);

// ---------- Extra 6, the shared plan ----------

/** Fully funded here means tuition and a living stipend are both covered in full. */
export const fullyFunded = (r: Pick<PlanRecord, "coverage">) => r.coverage.tuition === "yes" && r.coverage.stipend === "yes";

export type SharedItem = { name: string; official_url: string };
export type SharedPlan = {
  resultDate: IsoDate | null;
  /** How the date is known, for its wording. */
  kind: "announced" | "estimate" | "student_estimate" | "in_hand" | "degree_estimate" | "degree_in_hand";
  confidence: Confidence | null;
  summary: { total: number; fullyFunded: number; freeToApply: number };
  lanes: Record<LaneGroup | "varies", SharedItem[]>;
};

/** What a shared link may show: no marks, email, profile id or anything else from the profile. */
export function sharedPlan(items: readonly SavedItem[], estimate: SavedEstimate, records: readonly PlanRecord[], today: IsoDate): SharedPlan {
  const groups = groupByLane(withRecords(items, records), laneContextOn(estimate, today));
  const cut = (placed: Placed<{ record: PlanRecord }>[]): SharedItem[] => placed.map(({ item }) => ({ name: item.record.name, official_url: item.record.official_url }));
  const shown = Object.values(groups).flat().map((p) => p.item.record);
  const { clock } = estimate;
  return {
    resultDate: clock.resultDate,
    kind: clock.hecReminder ? (clock.kind === "in_hand" ? "degree_in_hand" : "degree_estimate") : clock.kind === "estimate" ? (clock.target?.method === "announced" ? "announced" : "estimate") : clock.kind === "in_hand" ? "in_hand" : "student_estimate",
    confidence: clock.confidence,
    summary: { total: shown.length, fullyFunded: shown.filter(fullyFunded).length, freeToApply: shown.filter((r) => r.free_to_apply === true).length },
    lanes: { now: cut(groups.now), after: cut(groups.after), next: cut(groups.next), varies: cut(groups.varies) },
  };
}

/** Joins the saved shortlist with its records. A record that is no longer verified drops out. */
export function withRecords<R extends { id: string }>(items: readonly SavedItem[], records: readonly R[]): (SavedItem & { record: R })[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  return items.flatMap((item) => {
    const record = byId.get(item.id);
    return record ? [{ ...item, record }] : [];
  });
}
