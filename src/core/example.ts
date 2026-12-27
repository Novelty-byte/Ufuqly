// The made-up student of the example plan (/example). Everything else on that page is real: the records, the dates and the matching.
import type { PlanProfile } from "./plan";

export const EXAMPLE = {
  board: "FBISE",
  student_group: "pre_engineering",
  stage: "class_12",
  marks_basis: "part1",
  marks_pct: 85,
  is_pakistani: true,
  birth_year: 2008,
  expected_result_month: null,
  budget_pkr: 300_000,
  countries: [], // any country, so the example shows them all
  fields: ["engineering", "computer_science"],
  tests: {},
} satisfies PlanProfile;
