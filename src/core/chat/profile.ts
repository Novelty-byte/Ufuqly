// Turns the chat's facts into the columns of `profiles` once the student taps "Looks right"
// (UFUQLY_BUILD_NOTES.md section 1, "Fields the plan doc's data model is missing").
import type { ResultClockKind } from "../result-clock";
import type { FieldKey, StudentTests } from "../requirements";
import type { IsoDate, MarksBasis, StudentGroup } from "../types";
import { countryName } from "./countries";
import { BUDGET_BANDS, OTHER_BOARD, requiredBasis, type ChatStage, type Facts } from "./facts";
import { needed, nextQuestion, type FlowContext } from "./flow";

/** What the chat writes. `lang`, `email` and `email_opt_in` keep their defaults or their saved values. */
export type ProfileColumns = {
  /** Null when the student's board isn't listed. */
  board: string | null;
  student_group: StudentGroup;
  stage: ChatStage;
  marks_basis: MarksBasis | null;
  marks_pct: number | null;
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
  if (!board || !group || !stage || !marks || !budget) return null; // nextQuestion already guarantees these
  const tests: StudentTests = {};
  if (facts.english) tests[facts.english.test] = facts.english.score;
  // Only what the summary card shows is saved: the SAT is left out unless the student is looking at the US.
  if (facts.sat && needed("sat", facts, ctx)) tests.sat = facts.sat;
  return {
    board: board === OTHER_BOARD ? null : board,
    student_group: group,
    stage,
    marks_basis: marks.basis ?? requiredBasis(facts),
    marks_pct: marks.pct,
    // Asked only for unlisted and A-level boards; every other board's students count as Pakistani.
    is_pakistani: needed("citizenship", facts, ctx) ? (facts.isPakistani ?? true) : true,
    birth_year: facts.birthYear ?? null,
    expected_result_month: facts.resultMonth && needed("resultMonth", facts, ctx) ? `${facts.resultMonth}-01` : null,
    budget_pkr: BUDGET_BANDS[budget],
    countries: (facts.countries ?? []).map(recordCountryName),
    fields: facts.fields ?? [],
    tests,
  };
}
