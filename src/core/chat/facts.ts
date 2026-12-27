// The facts the chat collects, their allowed values, and the checks code runs on every fact Gemini pulls
// out of a message (UFUQLY_BUILD_NOTES.md section 5, step 3). Nothing Gemini returns is kept unless it
// passes these checks; a refused value is asked again with its reason.
import type { Messages } from "@/messages/en";
import { aLevelPercent } from "../a-level";
import { monthOf, yearOf } from "../dates";
import { ENGLISH_TESTS, FIELDS, type FieldKey } from "../requirements";
import { isALevelBoard } from "../result-clock";
import { STUDENT_GROUPS, type IsoDate, type MarksBasis, type StudentGroup } from "../types";
import { countryName, isCountryCode } from "./countries";
import { formatMonth } from "./format";

/** The same in both languages. */
const TEST_NAMES = { ielts: "IELTS", toefl: "TOEFL", pte: "PTE", duolingo: "Duolingo", sat: "SAT" } as const;

export const OTHER_BOARD = "Other";

/** Citizenship is asked only for "Other", CAIE or Edexcel; every other board's students count as Pakistani. */
export function asksCitizenship(board: string | undefined): boolean {
  return board === OTHER_BOARD || isALevelBoard(board ?? null);
}

/** "bachelors" is the Master's path: no board, group or marks, but a CGPA and the month the degree finishes. */
export const CHAT_STAGES = ["class_11", "class_12", "finished", "bachelors"] as const;
export type ChatStage = (typeof CHAT_STAGES)[number];

export const FIELD_KEYS = Object.keys(FIELDS) as FieldKey[];

/** Family budget bands ("bands only, no exact income"), with the least each band means in PKR a year. */
export const BUDGET_BANDS = { none: 0, "1_to_5_lakh": 100_000, "5_to_15_lakh": 500_000, "15_lakh_plus": 1_500_000 } as const;
export type BudgetBand = keyof typeof BUDGET_BANDS;
export const BUDGET_BAND_IDS = Object.keys(BUDGET_BANDS) as BudgetBand[];

export type EnglishTestKey = (typeof ENGLISH_TESTS)[number];
export type EnglishTest = { test: EnglishTestKey; score: number };

export type MarksBasisChat = Exclude<MarksBasis, "cgpa">;

export type Marks = {
  /** The exam the marks are from; null when the student didn't say. */
  basis: MarksBasisChat | null;
  pct: number | null;
  /** A-level or O-level grades, one per subject. */
  grades: string[] | null;
  /** Answered "I don't know": the marks question is done, without marks. */
  unknown: boolean;
};

/** What the chat knows. A missing key hasn't been answered; null means answered with "none" or "skip". */
export type Facts = {
  birthYear?: number | null;
  isPakistani?: boolean;
  board?: string;
  group?: StudentGroup;
  stage?: ChatStage;
  /** `YYYY-MM`: when the student expects the result (boards without dates), or finishes the degree (Master's path; null = finished). */
  resultMonth?: string | null;
  marks?: Marks;
  /** Out of 4, on the Master's path only; null when the student doesn't know it. */
  cgpa?: number | null;
  /** Country codes; empty means any country. */
  countries?: string[];
  /** Empty means any field. */
  fields?: FieldKey[];
  budget?: BudgetBand;
  english?: EnglishTest | null;
  sat?: number | null;
};
export type FactId = keyof Facts;

export const FACT_IDS = [
  "birthYear",
  "isPakistani",
  "board",
  "group",
  "stage",
  "resultMonth",
  "marks",
  "cgpa",
  "countries",
  "fields",
  "budget",
  "english",
  "sat",
] as const satisfies readonly FactId[];

export const MAX_COUNTRIES = 5;
export const MAX_GRADES = 10;
/** Matches the `profiles.birth_year` check; a student must also be at least this many years old. */
export const FIRST_BIRTH_YEAR = 1980;
export const MIN_AGE = 12;
export const RESULT_MONTHS_AHEAD = 30;

export const SCORE_RULES = {
  ielts: { min: 0, max: 9, step: 0.5 },
  toefl: { min: 0, max: 120, step: 1 },
  pte: { min: 10, max: 90, step: 1 },
  duolingo: { min: 10, max: 160, step: 5 },
  sat: { min: 400, max: 1600, step: 10 },
} as const;
export type ScoreTest = keyof typeof SCORE_RULES;

export function validScore(test: ScoreTest, score: number): boolean {
  const { min, max, step } = SCORE_RULES[test];
  const steps = score / step;
  return Number.isFinite(score) && score >= min && score <= max && Math.abs(steps - Math.round(steps)) < 1e-9;
}

const GRADE = /^(A\*|[A-G]|U|[1-9])$/;

/** "a*", "A star" → "A*". Null when it isn't an O-level or A-level grade. */
export function normalizeGrade(grade: string): string | null {
  const g = grade.trim().toUpperCase().replace(/\s+/g, "").replace(/^ASTAR$/, "A*");
  return GRADE.test(g) ? g : null;
}

export const isGroup = (v: unknown): v is StudentGroup => (STUDENT_GROUPS as readonly unknown[]).includes(v);
export const isStage = (v: unknown): v is ChatStage => (CHAT_STAGES as readonly unknown[]).includes(v);
export const isFieldKey = (v: unknown): v is FieldKey => (FIELD_KEYS as readonly unknown[]).includes(v);
export const isBudgetBand = (v: unknown): v is BudgetBand => (BUDGET_BAND_IDS as readonly unknown[]).includes(v);

/** The marks the chat asks for: by stage, or grades for A-level boards. Null until the stage is known. */
export function requiredBasis(facts: Facts): MarksBasisChat | null {
  if (!facts.stage || facts.stage === "bachelors") return null;
  if (isALevelBoard(facts.board ?? null)) return "grades";
  return facts.stage === "class_11" ? "matric" : facts.stage === "class_12" ? "part1" : "final";
}

/** Is `YYYY-MM` a real month between this month and RESULT_MONTHS_AHEAD months from now? */
export function validResultMonth(month: string, today: IsoDate): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return false;
  const [year, mon] = [Number(m[1]), Number(m[2])];
  if (mon < 1 || mon > 12) return false;
  const index = year * 12 + mon - 1;
  const now = yearOf(today) * 12 + monthOf(today) - 1;
  return index >= now && index <= now + RESULT_MONTHS_AHEAD;
}

/** Facts as call 1 returns them: values as the student wrote them, not checked yet. */
export type RawFacts = {
  board?: string;
  group?: string;
  class?: string;
  marks_percent?: number;
  marks_obtained?: number;
  marks_total?: number;
  marks_exam?: string;
  cgpa?: number;
  degree_finished?: boolean;
  grades?: string[];
  birth_year?: number;
  age?: number;
  pakistani?: boolean;
  result_month?: string;
  countries?: string[];
  any_country?: boolean;
  fields?: string[];
  any_field?: boolean;
  /** The countries or fields come on top of the ones the student gave before ("I also want Germany"). */
  adds?: boolean;
  budget_band?: string;
  ielts?: number;
  toefl?: number;
  pte?: number;
  duolingo?: number;
  sat?: number;
  no_english_test?: boolean;
  no_sat?: boolean;
};

export const MARKS_EXAMS = ["matric", "part1", "part2", "o_level", "as_level", "a_level"] as const;

function examBasis(exam: string | undefined): MarksBasisChat | null {
  switch (exam) {
    case "matric":
    case "part1":
      return exam;
    case "part2":
      return "final";
    case "o_level":
    case "as_level":
    case "a_level":
      return "grades";
    default:
      return null;
  }
}

export type RefusalReason =
  | "marks_over_100"
  | "marks_negative"
  | "marks_over_total"
  | "marks_need_percent"
  | "grades_invalid"
  | "cgpa_range"
  | "birth_year"
  | "result_month"
  | "countries_max"
  | "score_range";

export type Refusal = {
  fact: FactId;
  /** The value as the student gave it, e.g. "140%". */
  value: string;
  reason: RefusalReason;
  /** marks_over_100: a likely meant percentage (740 → 74). */
  suggestion?: number;
  /** score_range: which test. */
  test?: ScoreTest;
};

export type FactCheck = { accepted: Partial<Facts>; refused: Refusal[] };

export type CheckContext = { boards: readonly string[]; today: IsoDate; facts: Facts };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 740% probably meant 74%: only offered when a tenth of the number is a passing percentage. */
function marksSuggestion(pct: number): number | undefined {
  const tenth = Math.round(pct) / 10;
  return tenth >= 33 && tenth <= 100 ? tenth : undefined;
}

function checkMarks(raw: RawFacts, facts: Facts): { marks?: Marks; refusal?: Refusal } | null {
  const aLevel = isALevelBoard(facts.board ?? null);
  if (raw.grades && raw.grades.length > 0) {
    const value = raw.grades.join(" ");
    if (facts.board !== undefined && facts.board !== OTHER_BOARD && !aLevel) {
      return { refusal: { fact: "marks", value, reason: "marks_need_percent" } };
    }
    const grades = raw.grades.map(normalizeGrade);
    if (grades.length > MAX_GRADES || grades.some((g) => g === null)) {
      return { refusal: { fact: "marks", value, reason: "grades_invalid" } };
    }
    const valid = grades as string[];
    return { marks: { basis: "grades", pct: aLevelPercent(valid), grades: valid, unknown: false } };
  }

  let pct: number;
  if (raw.marks_obtained !== undefined && raw.marks_total !== undefined) {
    const value = `${raw.marks_obtained}/${raw.marks_total}`;
    if (!(raw.marks_total > 0) || raw.marks_obtained < 0) return { refusal: { fact: "marks", value, reason: "marks_negative" } };
    if (raw.marks_obtained > raw.marks_total) return { refusal: { fact: "marks", value, reason: "marks_over_total" } };
    pct = round2((raw.marks_obtained / raw.marks_total) * 100);
  } else if (raw.marks_percent !== undefined || raw.marks_obtained !== undefined) {
    // Marks without a total ("my part 1 was 82") are a percentage.
    const percent = (raw.marks_percent ?? raw.marks_obtained) as number;
    const value = `${percent}%`;
    if (percent < 0) return { refusal: { fact: "marks", value, reason: "marks_negative" } };
    if (percent > 100) {
      return { refusal: { fact: "marks", value, reason: "marks_over_100", suggestion: marksSuggestion(percent) } };
    }
    pct = round2(percent);
  } else {
    return null;
  }
  // Without a named exam, the marks answer the marks question for the student's stage.
  const named = examBasis(raw.marks_exam);
  // A Class 12 student has no final result yet, so a percentage that was read as the final one is the Part I one.
  const basis = aLevel ? "grades" : facts.stage === "class_12" && named === "final" ? "part1" : (named ?? requiredBasis(facts));
  return { marks: { basis, pct, grades: null, unknown: false } };
}

export const CGPA_MAX = 4;

/** The CGPA, also when it was read as marks ("3.4/4", "I got 3.4"). */
function cgpaOf(raw: RawFacts): number | undefined {
  if (raw.cgpa !== undefined) return raw.cgpa;
  const marks = raw.marks_obtained ?? raw.marks_percent;
  return marks !== undefined && (raw.marks_total === CGPA_MAX || (raw.marks_total === undefined && marks <= CGPA_MAX)) ? marks : undefined;
}

function checkScore(test: ScoreTest, score: number): Refusal | null {
  return validScore(test, score) ? null : { fact: test === "sat" ? "sat" : "english", value: `${TEST_NAMES[test]} ${score}`, reason: "score_range", test };
}

export function checkFacts(raw: RawFacts, ctx: CheckContext): FactCheck {
  const accepted: Partial<Facts> = {};
  const refused: Refusal[] = [];
  const thisYear = yearOf(ctx.today);

  if (raw.birth_year !== undefined || raw.age !== undefined) {
    const year = raw.birth_year ?? thisYear - (raw.age as number);
    if (Number.isInteger(year) && year >= FIRST_BIRTH_YEAR && year <= thisYear - MIN_AGE) accepted.birthYear = year;
    else refused.push({ fact: "birthYear", value: raw.birth_year !== undefined ? String(raw.birth_year) : `age ${raw.age}`, reason: "birth_year" });
  }
  if (typeof raw.pakistani === "boolean") accepted.isPakistani = raw.pakistani;
  if (raw.board !== undefined && (raw.board === OTHER_BOARD || ctx.boards.includes(raw.board))) accepted.board = raw.board;
  if (isGroup(raw.group)) accepted.group = raw.group;
  if (isStage(raw.class)) accepted.stage = raw.class;
  const masters = (accepted.stage ?? ctx.facts.stage) === "bachelors";
  if (masters && (raw.degree_finished || (raw.result_month !== undefined && /^\d{4}-\d{2}$/.test(raw.result_month) && raw.result_month < ctx.today.slice(0, 7)))) {
    accepted.resultMonth = null; // a degree that finished in the past is finished
  } else if (raw.result_month !== undefined) {
    if (validResultMonth(raw.result_month, ctx.today)) accepted.resultMonth = raw.result_month;
    else refused.push({ fact: "resultMonth", value: raw.result_month, reason: "result_month" });
  }

  if (masters) {
    const cgpa = cgpaOf(raw);
    if (cgpa !== undefined && cgpa >= 0 && cgpa <= CGPA_MAX) accepted.cgpa = round2(cgpa);
    else if (cgpa !== undefined) refused.push({ fact: "cgpa", value: `CGPA ${cgpa}`, reason: "cgpa_range" });
  } else {
    const marks = checkMarks(raw, { ...ctx.facts, ...accepted });
    if (marks?.marks) accepted.marks = marks.marks;
    if (marks?.refusal) refused.push(marks.refusal);
  }

  if (raw.any_country) {
    accepted.countries = [];
  } else if (raw.countries && raw.countries.length > 0) {
    const said = [...new Set(raw.countries.map((c) => c.toUpperCase()).filter(isCountryCode))];
    const codes = withEarlier(raw, ctx.facts.countries, said);
    if (codes.length > MAX_COUNTRIES) refused.push({ fact: "countries", value: codes.map(countryName).join(", "), reason: "countries_max" });
    else if (said.length > 0) accepted.countries = codes;
  }

  if (raw.any_field) accepted.fields = [];
  else if (raw.fields && raw.fields.length > 0) {
    const keys = [...new Set(raw.fields.filter(isFieldKey))];
    if (keys.length > 0) accepted.fields = withEarlier(raw, ctx.facts.fields, keys);
  }

  if (isBudgetBand(raw.budget_band)) accepted.budget = raw.budget_band;

  const english = ENGLISH_TESTS.find((test) => raw[test] !== undefined);
  if (english) {
    const score = raw[english] as number;
    const refusal = checkScore(english, score);
    if (refusal) refused.push(refusal);
    else accepted.english = { test: english, score };
  } else if (raw.no_english_test) {
    accepted.english = null;
  }

  if (raw.sat !== undefined) {
    const refusal = checkScore("sat", raw.sat);
    if (refusal) refused.push(refusal);
    else accepted.sat = raw.sat;
  } else if (raw.no_sat) {
    accepted.sat = null;
  }

  return { accepted, refused };
}

/** A new list replaces the old one, unless the student is adding to it. An empty old list means "any", which stays. */
const withEarlier = <T,>(raw: RawFacts, earlier: readonly T[] | undefined, next: T[]): T[] =>
  !raw.adds || !earlier ? next : earlier.length === 0 ? [] : [...new Set([...earlier, ...next])];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Stores accepted facts. A fact that already had a different value is a correction. */
export function applyFacts(previous: Facts, accepted: Partial<Facts>): { facts: Facts; changed: FactId[] } {
  const facts: Facts = { ...previous };
  const changed: FactId[] = [];
  for (const id of FACT_IDS) {
    const next = accepted[id];
    if (next === undefined) continue;
    if (previous[id] !== undefined && !same(previous[id], next)) changed.push(id);
    Object.assign(facts, { [id]: next });
  }
  return { facts, changed };
}

/** A short phrase for one fact ("88% in Part I"), for replies and the summary card. */
export function describeFact(id: FactId, facts: Facts, m: Messages): string | null {
  const t = m.chat;
  const aLevel = isALevelBoard(facts.board ?? null);
  switch (id) {
    case "birthYear":
      return facts.birthYear === undefined ? null : facts.birthYear === null ? t.facts.birthYearSkipped : t.facts.bornIn(facts.birthYear);
    case "isPakistani":
      return facts.isPakistani === undefined ? null : facts.isPakistani ? t.facts.pakistani : t.facts.notPakistani;
    case "board":
      return facts.board === undefined ? null : facts.board === OTHER_BOARD ? t.facts.otherBoard : facts.board;
    case "group":
      return facts.group ? t.groups[facts.group] : null;
    case "stage":
      return facts.stage ? (aLevel ? t.stagesALevel : t.stages)[facts.stage] : null;
    case "resultMonth":
      if (facts.stage === "bachelors") return facts.resultMonth === undefined ? null : facts.resultMonth ? t.facts.degreeMonth(formatMonth(facts.resultMonth)) : t.facts.degreeFinished;
      return facts.resultMonth ? t.facts.resultMonth(formatMonth(facts.resultMonth)) : null;
    case "cgpa":
      return facts.cgpa === undefined ? null : facts.cgpa === null ? t.facts.cgpaUnknown : t.facts.cgpa(facts.cgpa);
    case "marks": {
      const m = facts.marks;
      if (!m) return null;
      if (m.unknown) return t.facts.marksUnknown;
      if (m.grades) return t.facts.grades(m.grades.join(" "), m.pct);
      return m.pct === null ? null : t.facts.marksPct(m.pct, m.basis ? t.exams[m.basis] : "");
    }
    case "countries":
      return facts.countries === undefined ? null : facts.countries.length === 0 ? t.facts.anyCountry : t.list(facts.countries.map(countryName));
    case "fields":
      return facts.fields === undefined ? null : facts.fields.length === 0 ? t.facts.anyField : t.list(facts.fields.map((f) => t.fields[f]));
    case "budget":
      return facts.budget ? t.budget[facts.budget] : null;
    case "english":
      return facts.english === undefined ? null : facts.english === null ? t.facts.englishNone : t.facts.english(t.tests[facts.english.test], facts.english.score);
    case "sat":
      return facts.sat === undefined ? null : facts.sat === null ? t.facts.satNone : t.facts.sat(facts.sat);
  }
}
