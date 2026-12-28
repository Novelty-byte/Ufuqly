// Scholarship matcher: hard filters, then a weighted score, then a shortlist of at most 40.
// Plan doc feature 4, with the build notes' changes: the level filter for the Master's path, the
// "Minimum marks %" filter (skipped for CGPA and for A-level grades with no IBCC estimate), and score
// parts kept so "why this was picked" is built from them, never written by the AI.
import { moveToYear, yearOf } from "./dates";
import {
  countryMatches,
  fieldFit,
  groupAllows,
  parseGroupRule,
  parseTests,
  testStatus,
  type FieldFit,
  type FieldKey,
  type StudentTests,
  type TestRequirement,
  type TestStatus,
} from "./requirements";
import type { Coverage, CoverageItem, IsoDate, MarksBasis, ResultRule, ScholarshipLevel, Stage, StudentGroup } from "./types";

/** Wide enough for every open scholarship that fits a student (27 at most, on 27 Dec 2026). */
export const SHORTLIST_MAX = 40;
/** The plan doc's lower target; when fewer records pass the hard filters, all of them are shown. */
export const SHORTLIST_MIN = 10;

/** Places kept for the best records whose deadline has passed, so open ones don't empty the Next cycle lane. */
export const PASSED_PLACES = 5;

/** Points per score part; they add up to 100. */
export const WEIGHTS = { marks: 20, funding: 35, country: 25, field: 20 } as const;

/** How much each coverage item counts towards the funding part (adds up to 1). */
const COVERAGE_WEIGHTS: Record<CoverageItem, number> = { tuition: 0.35, stipend: 0.25, housing: 0.15, flights: 0.1, insurance: 0.1, app_fee: 0.05 };
const COVERAGE_VALUE = { yes: 1, partly: 0.5, no: 0, not_stated: 0 } as const;
/** With a family budget above zero, half of whatever a scholarship leaves uncovered still counts. */
const BUDGET_SHARE = 0.5;

export type MatchProfile = {
  stage: Stage;
  group: StudentGroup | null;
  /** CAIE or Edexcel. */
  aLevel: boolean;
  isPakistani: boolean;
  birthYear: number | null;
  /** Null when not given, when A-level grades have no IBCC estimate, or for CGPA. */
  marksPct: number | null;
  marksBasis: MarksBasis | null;
  budgetPkr: number | null;
  countries: readonly string[];
  fields: readonly FieldKey[];
  tests: StudentTests;
};

export type MatchRecord = {
  id: string;
  name: string;
  country: string;
  level: ScholarshipLevel;
  coverage: Coverage;
  deadline: IsoDate | null;
  deadline_varies: boolean;
  result_rule: ResultRule;
  min_pct: number | null;
  age_max: number | null;
  groups_allowed: string | null;
  fields_of_study: string | null;
  tests_needed: string | null;
};

export type ExcludeReason = "level" | "country" | "age" | "group" | "marks";

export type MarksCheck = "met" | "no_requirement" | "not_given" | "skipped_cgpa" | "skipped_no_estimate";

export type ScoreParts = {
  marks: { points: number; check: MarksCheck; headroom: number | null };
  funding: { points: number; coverageShare: number; budgetHelps: boolean };
  /** "other" is only in plans saved before 27 Dec 2026: since then other countries are left out. */
  country: { points: number; fit: "no_preference" | "preferred" | "other" };
  field: { points: number; fit: FieldFit };
};

export type Match<R extends MatchRecord = MatchRecord> = {
  record: R;
  score: number;
  parts: ScoreParts;
  /** The readiness gap: each test the record names, and whether the student has it. */
  readiness: { requirement: TestRequirement; status: TestStatus }[];
  /** The records were checked for Pakistani students only. */
  checkNationality: boolean;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function allowedLevels(stage: Stage): readonly ScholarshipLevel[] {
  return stage === "bachelors" ? ["masters", "both"] : ["bachelors", "both"];
}

/** The first hard filter the record fails, or null when it passes them all. */
export function excludeReason(profile: MatchProfile, record: MatchRecord, today: IsoDate): ExcludeReason | null {
  if (!allowedLevels(profile.stage).includes(record.level)) return "level";
  if (profile.countries.length > 0 && !countryMatches(record.country, profile.countries)) return "country";
  if (profile.birthYear !== null && record.age_max !== null) {
    // Only the birth year is known, so use the youngest age she can be at the deadline. A passed one counts a year later, in the next round.
    let deadline = record.deadline ?? today;
    while (deadline < today) deadline = moveToYear(deadline, yearOf(deadline) + 1);
    const youngest = yearOf(deadline) - profile.birthYear - 1;
    if (youngest > record.age_max) return "age";
  }
  if (!groupAllows(parseGroupRule(record.groups_allowed), profile)) return "group";
  if (profile.marksPct !== null && record.min_pct !== null && profile.marksPct < record.min_pct) return "marks";
  return null;
}

function marksPart(profile: MatchProfile, record: MatchRecord): ScoreParts["marks"] {
  const max = WEIGHTS.marks;
  if (record.min_pct === null) return { points: max, check: "no_requirement", headroom: null };
  if (profile.marksPct === null) {
    const check: MarksCheck =
      profile.marksBasis === "cgpa" ? "skipped_cgpa" : profile.marksBasis === "grades" ? "skipped_no_estimate" : "not_given";
    return { points: max / 2, check, headroom: null };
  }
  const headroom = round1(profile.marksPct - record.min_pct);
  return { points: round1(max / 2 + Math.min(max / 2, headroom)), check: "met", headroom };
}

function fundingPart(profile: MatchProfile, record: MatchRecord): ScoreParts["funding"] {
  const share = (Object.keys(COVERAGE_WEIGHTS) as CoverageItem[]).reduce(
    (sum, item) => sum + COVERAGE_WEIGHTS[item] * COVERAGE_VALUE[record.coverage[item] ?? "not_stated"],
    0,
  );
  const budgetHelps = (profile.budgetPkr ?? 0) > 0 && share < 1;
  const counted = budgetHelps ? share + (1 - share) * BUDGET_SHARE : share;
  return { points: round1(WEIGHTS.funding * counted), coverageShare: Math.round(share * 1000) / 1000, budgetHelps };
}

/** Full points for every record: the hard filter has left out the countries the student didn't choose. */
const countryPart = (profile: MatchProfile): ScoreParts["country"] => ({ points: WEIGHTS.country, fit: profile.countries.length === 0 ? "no_preference" : "preferred" });

const FIELD_POINTS: Record<FieldFit, number> = { no_preference: 1, open: 1, match: 1, unknown: 0.5, no_match: 0, excluded: 0 };

function fieldPart(profile: MatchProfile, record: MatchRecord): ScoreParts["field"] {
  const fit = fieldFit(record.fields_of_study, profile.fields);
  return { points: WEIGHTS.field * FIELD_POINTS[fit], fit };
}

export function scoreRecord<R extends MatchRecord>(profile: MatchProfile, record: R): Match<R> {
  const parts: ScoreParts = {
    marks: marksPart(profile, record),
    funding: fundingPart(profile, record),
    country: countryPart(profile),
    field: fieldPart(profile, record),
  };
  const score = round1(parts.marks.points + parts.funding.points + parts.country.points + parts.field.points);
  const readiness = parseTests(record.tests_needed).map((requirement) => ({ requirement, status: testStatus(requirement, profile.tests) }));
  return { record, score, parts, readiness, checkNationality: !profile.isPakistani };
}

/**
 * The shortlist: records that pass every hard filter, best score first, at most 40. Records whose
 * deadline has passed rank after those the student can still make (there is nothing to apply to yet), and
 * the best of them keep PASSED_PLACES of the places.
 */
export function matchScholarships<R extends MatchRecord>(profile: MatchProfile, records: readonly R[], today: IsoDate): Match<R>[] {
  const stillOpen = (r: MatchRecord) => r.deadline_varies || (r.deadline !== null && r.deadline >= today);
  const ranked = records
    .filter((r) => excludeReason(profile, r, today) === null)
    .map((r) => scoreRecord(profile, r))
    .sort(
      (a, b) =>
        Number(stillOpen(b.record)) - Number(stillOpen(a.record)) ||
        b.score - a.score ||
        (a.record.deadline ?? "9999").localeCompare(b.record.deadline ?? "9999") ||
        a.record.name.localeCompare(b.record.name),
    );
  const open = ranked.filter((m) => stillOpen(m.record));
  const passed = ranked.slice(open.length);
  const places = Math.min(passed.length, Math.max(PASSED_PLACES, SHORTLIST_MAX - open.length));
  return [...open.slice(0, SHORTLIST_MAX - places), ...passed.slice(0, places)];
}
