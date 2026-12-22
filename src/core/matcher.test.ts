import { describe, expect, it } from "vitest";
import { excludeReason, matchScholarships, scoreRecord, SHORTLIST_MAX, type MatchProfile, type MatchRecord } from "./matcher";

const TODAY = "2026-12-22";
const FULL = { tuition: "yes", stipend: "yes", housing: "yes", flights: "yes", insurance: "yes", app_fee: "yes" } as const;

// Test fixtures only: made-up records, not real scholarships.
let n = 0;
function rec(extra: Partial<MatchRecord> = {}): MatchRecord {
  n += 1;
  return {
    id: `r${n}`,
    name: `Fixture ${n}`,
    country: "UK",
    level: "bachelors",
    coverage: FULL,
    deadline: "2027-03-01",
    deadline_varies: false,
    result_rule: "provisional_ok",
    min_pct: null,
    age_max: null,
    groups_allowed: "Any",
    fields_of_study: "Any",
    tests_needed: null,
    ...extra,
  };
}

const student: MatchProfile = {
  stage: "class_12",
  group: "pre_engineering",
  aLevel: false,
  isPakistani: true,
  birthYear: 2008,
  marksPct: 88,
  marksBasis: "part1",
  budgetPkr: 0,
  countries: ["UK"],
  fields: ["engineering"],
  tests: {},
};

describe("hard filters", () => {
  it("level: school students see Bachelor's and Both; the Master's stage sees Master's and Both", () => {
    expect(excludeReason(student, rec({ level: "masters" }), TODAY)).toBe("level");
    expect(excludeReason(student, rec({ level: "both" }), TODAY)).toBeNull();
    const masters = { ...student, stage: "bachelors" as const, marksPct: null, marksBasis: "cgpa" as const };
    expect(excludeReason(masters, rec({ level: "bachelors" }), TODAY)).toBe("level");
    expect(excludeReason(masters, rec({ level: "masters" }), TODAY)).toBeNull();
  });

  it("age: uses the youngest she can be at the deadline (only the birth year is known)", () => {
    const r = rec({ age_max: 24, deadline: "2027-02-01" });
    expect(excludeReason({ ...student, birthYear: 2002 }, r, TODAY)).toBeNull(); // 24 or 25
    expect(excludeReason({ ...student, birthYear: 2001 }, r, TODAY)).toBe("age"); // 25 or 26
    expect(excludeReason({ ...student, birthYear: null }, r, TODAY)).toBeNull();
  });

  it("group: a record for named groups excludes the others", () => {
    const r = rec({ groups_allowed: "Pre-Engineering / ICS" });
    expect(excludeReason(student, r, TODAY)).toBeNull();
    expect(excludeReason({ ...student, group: "commerce" }, r, TODAY)).toBe("group");
  });

  it("marks: below the minimum is excluded; CGPA and A-level grades with no estimate skip the filter", () => {
    const r = rec({ min_pct: 80 });
    expect(excludeReason({ ...student, marksPct: 75 }, r, TODAY)).toBe("marks");
    expect(excludeReason({ ...student, marksPct: null, marksBasis: "grades", aLevel: true }, r, TODAY)).toBeNull();
    expect(scoreRecord({ ...student, marksPct: null, marksBasis: "grades" }, r).parts.marks.check).toBe("skipped_no_estimate");
    expect(scoreRecord({ ...student, marksPct: null, marksBasis: "cgpa" }, r).parts.marks.check).toBe("skipped_cgpa");
  });
});

describe("score", () => {
  it("adds marks, funding, country and field parts up to 100", () => {
    const m = scoreRecord(student, rec({ min_pct: 80 }));
    expect(m.parts).toMatchObject({
      marks: { points: 18, check: "met", headroom: 8 },
      funding: { points: 35, coverageShare: 1 },
      country: { points: 25, fit: "preferred" },
      field: { points: 20, fit: "open" },
    });
    expect(m.score).toBe(98);
  });

  it("scores partial funding lower, and a family budget softens that", () => {
    const partial = rec({ coverage: { tuition: "yes", stipend: "partly", housing: "no", flights: "no", insurance: "not_stated", app_fee: "no" } });
    const noBudget = scoreRecord(student, partial).parts.funding;
    expect(noBudget).toMatchObject({ coverageShare: 0.475, budgetHelps: false, points: 16.6 });
    const withBudget = scoreRecord({ ...student, budgetPkr: 500_000 }, partial).parts.funding;
    expect(withBudget).toMatchObject({ budgetHelps: true, points: 25.8 });
  });

  it("gives no country points outside her countries, and full points when she has no preference", () => {
    expect(scoreRecord(student, rec({ country: "Japan" })).parts.country).toEqual({ points: 0, fit: "other" });
    expect(scoreRecord({ ...student, countries: [] }, rec({ country: "Japan" })).parts.country.points).toBe(25);
  });

  it("lists the readiness gap from the record's tests", () => {
    const m = scoreRecord({ ...student, tests: { ielts: 6 } }, rec({ tests_needed: "SAT or ACT; IELTS 6.5" }));
    expect(m.readiness.map((r) => r.status)).toEqual(["missing", "score_low"]);
  });

  it("asks a student who isn't Pakistani to check nationality rules", () => {
    expect(scoreRecord({ ...student, isPakistani: false }, rec()).checkNationality).toBe(true);
  });
});

describe("shortlist", () => {
  it("returns at most 20, best score first", () => {
    const records = Array.from({ length: 25 }, (_, i) => rec({ country: i % 2 ? "UK" : "Japan" }));
    const list = matchScholarships(student, records, TODAY);
    expect(list).toHaveLength(SHORTLIST_MAX);
    expect(list.slice(0, 12).every((m) => m.record.country === "UK")).toBe(true);
    expect(list.map((m) => m.score)).toEqual([...list.map((m) => m.score)].sort((a, b) => b - a));
  });

  it("keeps places for the 5 best passed records, so open ones don't empty the Next cycle lane", () => {
    const open = Array.from({ length: 30 }, () => rec({ country: "Japan" }));
    const passed = Array.from({ length: 8 }, (_, i) => rec({ deadline: "2026-11-30", country: i < 5 ? "UK" : "Japan" }));
    const list = matchScholarships(student, [...open, ...passed], TODAY);
    expect(list).toHaveLength(SHORTLIST_MAX);
    expect(list.slice(15).map((m) => m.record.id).sort()).toEqual(passed.slice(0, 5).map((r) => r.id).sort());
    // with few open ones, passed records fill the rest
    expect(matchScholarships(student, [...open.slice(0, 2), ...passed], TODAY)).toHaveLength(10);
  });

  it("drops records that fail a hard filter, and ranks passed deadlines after open ones", () => {
    const passed = rec({ name: "Passed", deadline: "2026-11-30" });
    const openLower = rec({ name: "Open", country: "Japan" });
    const varies = rec({ name: "Varies", deadline: null, deadline_varies: true, country: "Japan" });
    const masters = rec({ name: "Masters", level: "masters" });
    const list = matchScholarships(student, [passed, openLower, varies, masters], TODAY);
    // "Open" and "Varies" tie on score; the dated one comes first.
    expect(list.map((m) => m.record.name)).toEqual(["Open", "Varies", "Passed"]);
  });
});
