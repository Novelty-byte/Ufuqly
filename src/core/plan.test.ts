import { describe, expect, it } from "vitest";
import { whatIfLate } from "./lanes";
import {
  buildPlan,
  canEnter,
  groupByLane,
  inChosenCountries,
  laneContextOn,
  laneGroup,
  noUpfrontCost,
  sharedPlan,
  moreToAdd,
  whileYouWait,
  withRecords,
  type PlanCompetition,
  type PlanProfile,
  type PlanRecord,
} from "./plan";
import type { BoardResultRow } from "./types";

const TODAY = "2026-12-22";
const profile: PlanProfile = {
  board: "Test Board",
  student_group: "pre_medical",
  stage: "class_12",
  marks_basis: "part1",
  marks_pct: 88,
  is_pakistani: true,
  birth_year: 2008,
  expected_result_month: null,
  budget_pkr: 100_000,
  countries: ["UK"],
  fields: ["medicine"],
  tests: { ielts: 6.5 },
};
// The Part II result is estimated for 5 Aug 2027 from last year's date.
const history: BoardResultRow[] = [
  { board: "Test Board", exam: "hssc_part2", year: 2026, student_group: "all", status: "result_out", exam_end: "2026-05-20", result_date: "2026-08-05" },
];

// Test fixtures only: made-up records, not real scholarships or competitions.
const rec = (id: string, extra: Partial<PlanRecord> = {}): PlanRecord => ({
  id,
  name: `Fixture ${id}`,
  provider: "Fixture Foundation",
  country: "UK",
  level: "bachelors",
  coverage: { tuition: "yes", stipend: "yes" },
  deadline: "2027-03-01",
  deadline_varies: false,
  result_rule: "provisional_ok",
  min_pct: null,
  age_max: null,
  groups_allowed: "Any",
  fields_of_study: "Any",
  tests_needed: "none",
  official_url: `https://${id}.example.org/`,
  free_to_apply: true,
  last_checked: "2026-12-01",
  college_unitid: null,
  ...extra,
});
const varies = (id: string, extra: Partial<PlanRecord> = {}) => rec(id, { deadline: null, deadline_varies: true, ...extra });
const records = [
  rec("later", { deadline: "2027-05-01" }),
  rec("sooner", { deadline: "2027-02-01", coverage: { tuition: "yes" }, free_to_apply: null }),
  rec("after", { result_rule: "final_required", deadline: "2027-08-15" }),
  rec("passed", { deadline: "2026-11-01" }),
  varies("v1"),
  varies("v2", { coverage: { tuition: "partly" } }),
  varies("v3", { coverage: { stipend: "partly" } }),
  varies("v4", { coverage: {} }),
];
const plan = buildPlan(profile, records, history, TODAY);
const ctx = { ...plan.result_estimate.lanes, today: TODAY };
const ids = (placed: { item: { record: PlanRecord } }[]) => placed.map((p) => p.item.record.id);

describe("building a plan", () => {
  it("saves the shortlist's ids with their score parts, the Result Clock and its confidence", () => {
    expect(plan.result_estimate.clock).toMatchObject({ kind: "estimate", resultDate: "2027-08-05" });
    expect(plan.confidence).toBe("low");
    expect(plan.items[0]).toEqual({ id: expect.any(String), score: expect.any(Number), parts: expect.objectContaining({ funding: expect.anything() }) });
    // nothing from the profile is copied into the items
    expect(JSON.stringify(plan.items)).not.toContain("marks_pct");
    expect(plan.result_estimate.lanes).not.toHaveProperty("today");
  });

  it("keeps every record whose deadline each university sets", () => {
    expect(plan.items.map((i) => i.id)).toEqual(expect.arrayContaining(["v1", "v2", "v3", "v4"]));
  });
});

describe("the countries the student chose", () => {
  const abroad = rec("abroad", { country: "Japan" });

  it("are the only ones in the plan", () => {
    expect(buildPlan(profile, [...records, abroad], history, TODAY).items).toEqual(plan.items);
  });

  it("are the only ones shown from a plan saved before that rule", () => {
    const [first] = plan.items;
    const old = { ...first, id: "abroad", parts: { ...first.parts, country: { points: 0, fit: "other" as const } } };
    expect(inChosenCountries([...plan.items, old])).toEqual(plan.items);
  });
});

describe("the three lanes", () => {
  const groups = groupByLane(withRecords(plan.items, records), ctx);

  it("puts records in lanes, soonest deadline first, with the others in their own group", () => {
    expect(ids(groups.now)).toEqual(["sooner", "later"]);
    expect(ids(groups.after)).toEqual(["after"]);
    expect(ids(groups.next)).toEqual(["passed"]);
    expect(ids(groups.varies)).toEqual(["v1", "v2", "v3", "v4"]);
    expect(laneGroup("deadline_varies")).toBeNull();
  });

  it("moves a record to Next cycle once its deadline passes, without building the plan again", () => {
    const later = groupByLane(withRecords(plan.items, records), { ...ctx, today: "2027-02-02" });
    expect(ids(later.next)).toContain("sooner");
  });

  it("puts everything this board's result is too late for under Next cycle, with nothing left to apply to now", () => {
    const punjab = history.map((h) => ({ ...h, exam_end: null, result_date: "2026-09-23" }));
    const { items, result_estimate } = buildPlan(profile, records, punjab, TODAY);
    const lanes = groupByLane(withRecords(items, records), laneContextOn(result_estimate, TODAY));
    expect(ids(lanes.now)).toEqual([]);
    expect(ids(lanes.next)).toEqual(expect.arrayContaining(["sooner", "later", "passed"]));
  });

  it("extra 1: a deadline inside the 2 late weeks changes lane, and nothing else does", () => {
    expect(whatIfLate(records, ctx).changes).toEqual([{ id: "after", from: "apply_after_result", to: "next_cycle" }]);
  });

  it("drops a record that is no longer verified", () => {
    expect(withRecords(plan.items, records.slice(1)).map((i) => i.id)).not.toContain("later");
  });
});

describe("extra 7: no upfront cost", () => {
  const check = (extra: Partial<PlanRecord>, tests = profile.tests) => noUpfrontCost(rec("x", extra), tests);
  it("keeps free applications that need no test, or only a test the student has", () => {
    expect(check({ tests_needed: "none" })).toBe(true);
    expect(check({ tests_needed: "IELTS 6.0" })).toBe(true);
    expect(check({ tests_needed: "IELTS 6.0 or TOEFL 80" })).toBe(true);
  });
  it("leaves out fees, missing or low tests, and anything not stated", () => {
    expect(check({ free_to_apply: false })).toBe(false);
    expect(check({ free_to_apply: null })).toBe(false);
    expect(check({ tests_needed: null })).toBe(false);
    expect(check({ tests_needed: "SAT 1400" })).toBe(false);
    expect(check({ tests_needed: "IELTS 7.0" })).toBe(false);
    expect(check({ tests_needed: "IELTS 6.0; SAT" })).toBe(false);
    expect(check({ tests_needed: "As set by the university" })).toBe(false);
    expect(check({ tests_needed: "IELTS 6.0" }, {})).toBe(false);
  });
});

describe("extra 8: while you wait", () => {
  const comp = (id: string, classes: string | null, extra: Partial<PlanCompetition> = {}): PlanCompetition => ({
    id,
    name: `Contest ${id}`,
    tier: "C",
    subject: "Physics",
    classes,
    max_age: null,
    deadline: "2027-02-10",
    official_url: `https://${id}.example.org/`,
    ...extra,
  });
  const enter = (classes: string | null, stage: PlanProfile["stage"], birth_year: number | null = 2009, extra = {}) => canEnter(comp("c", classes, extra), { stage, birth_year });

  it("reads who can enter from the record's own words", () => {
    expect(enter("Class 9-12", "class_12")).toBe(true);
    expect(enter("Class 9-10 (under 16 on 31 Dec)", "class_12")).toBe(false);
    expect(enter("Class 9-12", "finished")).toBe(false);
    expect(enter("Class 9–12", "class_12")).toBe(true);
    expect(enter("Class 9–10", "class_12")).toBe(false);
    expect(enter("Ages 13-18", "class_12")).toBe(true);
    expect(enter("Ages 13-18", "class_12", 2005)).toBe(false);
    expect(enter("Ages 19 and under", "class_12", 2005, { max_age: 19 })).toBe(false);
    expect(enter("All classes (8+ age)", "class_11")).toBe(true);
    expect(enter("Pre-college students (open to all)", "class_12")).toBe(true);
    expect(enter("Middle and high school students (teams of 1-6)", "class_12")).toBe(true);
    expect(enter("All", "finished")).toBe(true);
    expect(enter(null, "class_12")).toBe(false);
  });

  it("puts the student's fields first, then the tier, then the deadline, and leaves out passed ones", () => {
    const all = [
      comp("late-c", "Class 9-12", { deadline: "2027-03-01" }),
      comp("soon-c", "Class 9-12"),
      comp("s-tier", "Class 9-12", { tier: "S" }),
      comp("medical", "Class 9-12", { subject: "Medicine" }),
      comp("passed", "Class 9-12", { tier: "S", deadline: "2026-12-01" }),
    ];
    expect(whileYouWait(all, profile, TODAY).map((c) => c.id)).toEqual(["medical", "s-tier", "soon-c", "late-c"]);
    const hacks = [comp("open", "Class 9-12", { subject: "Hackathon: build anything" }), comp("care", "Class 9-12", { subject: "Hackathon: healthcare" })];
    expect(whileYouWait(hacks, profile, TODAY).map((c) => c.id)).toEqual(["care"]);
    expect(whileYouWait(hacks, { ...profile, student_group: "ics", fields: [] }, TODAY)).toHaveLength(2);
    expect(whileYouWait(Array.from({ length: 9 }, (_, i) => comp(String(i), "All")), profile, TODAY)).toHaveLength(6);

    // the calendar also offers the others that fit, and only those
    const nine = [...Array.from({ length: 8 }, (_, i) => comp(`fits${i}`, "All", { subject: "Biology" })), comp("essay", "All", { subject: "Essay writing" }), comp("old", "All", { subject: "Biology", deadline: "2026-01-01" })];
    expect(whileYouWait(nine, profile, TODAY).map((c) => c.id)).toEqual(["fits0", "fits1", "fits2", "fits3", "fits4", "fits5"]);
    expect(moreToAdd(nine, profile, TODAY).map((c) => c.id)).toEqual(["fits6", "fits7"]);
  });
});

describe("extra 6: the shared plan", () => {
  const shared = sharedPlan(plan.items, plan.result_estimate, records, TODAY);

  it("holds only the result date, confidence, counts, lanes, item names and official links", () => {
    expect(Object.keys(shared).sort()).toEqual(["confidence", "kind", "lanes", "resultDate", "summary"]);
    expect(shared).toMatchObject({ resultDate: "2027-08-05", confidence: "low", kind: "estimate" });
    for (const item of Object.values(shared.lanes).flat()) expect(Object.keys(item).sort()).toEqual(["name", "official_url"]);
    expect(shared.lanes.now.map((i) => i.name)).toEqual(["Fixture sooner", "Fixture later"]);
  });

  it("counts fully funded items (tuition and stipend) and items marked free to apply", () => {
    expect(shared.summary).toEqual({ total: 8, fullyFunded: 4, freeToApply: 7 });
  });
});

describe("the Master's path", () => {
  const masters: PlanProfile = { ...profile, board: null, student_group: null, stage: "bachelors", marks_basis: "cgpa", marks_pct: null, expected_result_month: "2027-06-01" };
  const mixed = [rec("bachelors"), rec("masters", { level: "masters", min_pct: 70, result_rule: "final_required", deadline: "2027-09-01" }), rec("both", { level: "both" })];
  const ids = (p: PlanProfile) => buildPlan(p, mixed, history, TODAY).items.map((i) => i.id).sort();

  it("shows a Master's applicant only Master's and Both records, and everyone else never a Master's-only one", () => {
    expect(ids(masters)).toEqual(["both", "masters"]);
    for (const stage of ["class_11", "class_12", "finished"] as const) expect(ids({ ...profile, stage })).toEqual(["bachelors", "both"]);
  });

  it("runs the lanes on the month the degree finishes, and skips the marks filter", () => {
    const plan = buildPlan(masters, mixed, history, TODAY);
    expect(plan.result_estimate.clock).toMatchObject({ kind: "student_estimate", resultDate: "2027-06-30", hecReminder: true, papersReadyTo: null });
    const lanes = groupByLane(withRecords(plan.items, mixed), { ...plan.result_estimate.lanes, today: TODAY });
    expect(lanes.after.map((p) => p.item.id)).toEqual(["masters"]);
    expect(lanes.after[0].item.parts.marks.check).toBe("skipped_cgpa");
    expect(sharedPlan(plan.items, plan.result_estimate, mixed, TODAY).kind).toBe("degree_estimate");
    const finished = buildPlan({ ...masters, expected_result_month: null }, mixed, history, TODAY);
    expect(groupByLane(withRecords(finished.items, mixed), { ...finished.result_estimate.lanes, today: TODAY }).now).toHaveLength(2);
  });
});
