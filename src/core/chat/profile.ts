// Turns the chat's facts into the columns of `profiles` once the student taps "Looks right"
// (UFUQLY_BUILD_NOTES.md section 1, "Fields the plan doc's data model is missing").
import type { ResultClockKind } from "../result-clock";
import type { FieldKey, StudentTests } from "../requirements";
import type { IsoDate, MarksBasis, StudentGroup } from "../types";
import { ENGLISH_TESTS } from "../requirements";
import { COUNTRY_CODES, countryName } from "./countries";
import { asksCitizenship, BUDGET_BAND_IDS, BUDGET_BANDS, OTHER_BOARD, requiredBasis, type ChatStage, type Facts } from "./facts";
import { needed, nextQuestion, type FlowContext } from "./flow";

/** What the chat writes. `lang` is saved beside it, from the page's language; `email` and `email_opt_in` keep their saved values. */
export type ProfileColumns = {
  /** Null when the student's board isn't listed. */
  board: string | null;
  /** Null on the Master's path, like the board. */
  student_group: StudentGroup | null;
  stage: ChatStage;
  marks_basis: MarksBasis | null;
  marks_pct: number | null;
  /** Master's path only. */
  cgpa: number | null;
  is_pakistani: boolean;
  birth_year: number | null;
  expected_result_month: IsoDate | null;
  budget_pkr: number;
  countries: string[];
  fields: FieldKey[];
  tests: StudentTests;
};

// Where the records' country text differs from the runtime's region names.
const RECORD_NAMES: Readonly<Record<string, string>> = { US: "USA", GB: "UK", AE: "UAE", HK: "Hong Kong", EU: "Europe" };

/** A country code as the scholarship records write it ("GB" → "UK"), so the matcher finds it. */
export const recordCountryName = (code: string): string => RECORD_NAMES[code] ?? countryName(code);

/** The profile for these facts, or null while the chat still has a question to ask. */
export function toProfile(facts: Facts, clockKind: ResultClockKind | null): ProfileColumns | null {
  const ctx: FlowContext = { turns: 1, clockKind };
  if (nextQuestion(facts, ctx) !== "summary") return null;
  const { board, group, stage, marks, budget } = facts;
  if (!stage || !budget) return null; // nextQuestion already guarantees these, and the ones below
  const tests: StudentTests = {};
  if (facts.english) tests[facts.english.test] = facts.english.score;
  // Only what the summary card shows is saved: the SAT is left out unless the student is looking at the US.
  if (facts.sat && needed("sat", facts, ctx)) tests.sat = facts.sat;
  const shared = {
    stage,
    birth_year: facts.birthYear ?? null,
    expected_result_month: facts.resultMonth && needed("resultMonth", facts, ctx) ? `${facts.resultMonth}-01` : null,
    budget_pkr: BUDGET_BANDS[budget],
    countries: (facts.countries ?? []).map(recordCountryName),
    fields: facts.fields ?? [],
    tests,
  };
  // There is no official CGPA-to-percentage table, so no percentage is saved.
  if (stage === "bachelors") {
    return { ...shared, board: null, student_group: null, marks_basis: "cgpa", marks_pct: null, cgpa: facts.cgpa ?? null, is_pakistani: facts.isPakistani ?? true };
  }
  if (!board || !group || !marks) return null;
  return {
    ...shared,
    board: board === OTHER_BOARD ? null : board,
    student_group: group,
    marks_basis: marks.basis ?? requiredBasis(facts),
    marks_pct: marks.pct,
    cgpa: null,
    // Asked only for unlisted and A-level boards; every other board's students count as Pakistani.
    is_pakistani: needed("citizenship", facts, ctx) ? (facts.isPakistani ?? true) : true,
  };
}

/** The chat's facts for a saved profile, so the plan page's chat can change them in a new tab. */
export function toFacts(p: ProfileColumns): Facts {
  const english = ENGLISH_TESTS.find((test) => p.tests[test] !== undefined);
  const month = p.expected_result_month?.slice(0, 7);
  const board = p.board ?? OTHER_BOARD;
  const school: Facts =
    p.stage === "bachelors"
      ? { isPakistani: p.is_pakistani, resultMonth: month ?? null, cgpa: p.cgpa }
      : {
          ...(asksCitizenship(board) ? { isPakistani: p.is_pakistani } : {}),
          board,
          ...(p.student_group ? { group: p.student_group } : {}),
          ...(month ? { resultMonth: month } : {}),
          marks: { basis: p.marks_basis === "cgpa" ? null : p.marks_basis, pct: p.marks_pct, grades: null, unknown: p.marks_pct === null },
        };
  return {
    birthYear: p.birth_year,
    ...school,
    stage: p.stage,
    countries: p.countries.flatMap((name) => COUNTRY_CODES.find((code) => recordCountryName(code) === name) ?? []),
    fields: p.fields,
    budget: BUDGET_BAND_IDS.findLast((band) => BUDGET_BANDS[band] <= p.budget_pkr) ?? "none",
    english: english ? { test: english, score: p.tests[english] as number } : null,
    sat: p.tests.sat ?? null,
  };
}
