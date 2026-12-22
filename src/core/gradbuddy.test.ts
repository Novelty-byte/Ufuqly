// Runs on GradBuddy's own answers, recorded on 22 Dec 2026 (src/core/gradbuddy/recorded).
import { describe, expect, it } from "vitest";
import { collegeSchema, costSchema, homeState, matchMajor, planRequest, toCost } from "./gradbuddy";
import amherst from "./gradbuddy/recorded/college-164465.json";
import mit from "./gradbuddy/recorded/college-166683.json";
import pomona from "./gradbuddy/recorded/college-121345.json";
import monthly from "./gradbuddy/recorded/plan-monthly.json";
import years from "./gradbuddy/recorded/plan-years.json";
import campusJob from "./gradbuddy/recorded/plan-years-campus-job.json";
import { FIELDS, type FieldKey } from "./requirements";

const colleges = { amherst: collegeSchema.parse(amherst), mit: collegeSchema.parse(mit), pomona: collegeSchema.parse(pomona) };

describe("the major we send", () => {
  it.each([
    ["mit", ["engineering"], "Mechanical Engineering"],
    ["mit", ["computer_science"], "Computer Science"],
    ["mit", ["architecture_design"], "Architecture"],
    ["mit", ["business"], "Business/Commerce, General"],
    ["amherst", ["medicine"], "Biology, General"],
    ["amherst", ["law"], "Legal Research and Advanced Professional Studies"],
    ["amherst", ["business"], "Economics"],
    ["amherst", ["engineering", "economics"], "Economics"], // Amherst reports no engineering: her next field
  ] as const)("at %s, %j is %s", (at, fields, name) => {
    const { major, matched } = matchMajor(colleges[at].majors, fields);
    expect(major.name).toBe(name);
    expect(matched).toBe(true);
  });

  it("falls back to a broad major from the same list", () => {
    for (const fields of [["engineering"], []] as FieldKey[][]) {
      expect(matchMajor(colleges.amherst.majors, fields)).toMatchObject({ matched: false, major: { cip_code: "24.01" } });
    }
    expect(matchMajor([{ cip_code: "50.09", name: "Music", at_school: true }], ["law"])).toMatchObject({ matched: false, major: { name: "Music" } });
  });

  it("is always a name from the college's own majors", () => {
    for (const college of Object.values(colleges)) {
      expect(college.majors.every((m) => m.at_school)).toBe(true);
      for (const field of Object.keys(FIELDS) as FieldKey[]) expect(college.majors).toContain(matchMajor(college.majors, [field]).major);
    }
  });
});

describe("the request", () => {
  const at = { unitid: "164465", major: "Economics", collegeState: "MA", campusJob: false };

  it("never sends the college's own state", () => {
    expect(homeState("MA")).toBe("CA");
    expect(homeState(colleges.pomona.state)).toBe("NY");
  });

  it("turns every loan off and always sends the aid list", () => {
    expect(planRequest(at)).toEqual({
      person: {
        college: "164465",
        major: "Economics",
        state: "CA",
        degree_type: "bachelors",
        family_income: 0,
        show_federal_loans: false,
        subsidized_loan_eligible: false,
        show_private_loans: false,
        scholarships: [],
      },
    });
  });

  it("adds 3000 dollars a year only for the campus job", () => {
    expect(planRequest({ ...at, campusJob: true }).person).toMatchObject({ student_employment_contribution: 3000 });
  });
});

describe("the answer", () => {
  const picked = matchMajor(colleges.amherst.majors, ["medicine"]);

  it("a gap by year: the total, each year, the costs and the pay at the college", () => {
    const cost = toCost(years, "Amherst College", picked);
    expect(cost.gap).toEqual({
      kind: "years",
      total: 427450,
      years: [
        { year: 1, amount: 101111 },
        { year: 2, amount: 104852 },
        { year: 3, amount: 108732 },
        { year: 4, amount: 112755 },
      ],
    });
    expect(cost.title).toBe(years.explanation.title);
    expect(cost.lead).toBe(years.explanation.lead);
    expect(cost.costs).toEqual({ tuition: 78596, room: 20508, other: 2007 });
    expect([cost.aid, cost.job]).toEqual([0, 0]);
    expect(cost.pay).toEqual({ amount: picked.major.pay?.amount, scope: "college" });
    expect(cost.link.url).toBe(years.link.url);
  });

  it("a gap by month", () => {
    expect(toCost(monthly, "University of Minnesota-Twin Cities", picked).gap).toEqual({ kind: "monthly", budget: 11, need: 3970, gap: 3959 });
  });

  it("drops the private-loan fix by its key and keeps the others in order", () => {
    expect(years.explanation.fixes.map((f) => f.key)).toContain("private");
    expect(toCost(years, "", picked).fixes.map((f) => f.key)).toEqual(["earn", "school"]);
    expect(toCost(monthly, "", picked).fixes.map((f) => f.key)).toEqual(["earn", "school", "major"]);
  });

  it("the campus job makes the gap smaller", () => {
    const cost = toCost(campusJob, "", picked);
    expect(cost.job).toBe(3000);
    expect(cost.gap).toMatchObject({ kind: "years", total: 415450 });
  });

  it("aid that covers everything has no gap and no fixes", () => {
    const covered = { ...years, explanation: { kind: "no-loans", title: "Covered", lead: "Nothing to borrow." } };
    expect(toCost(covered, "", picked)).toMatchObject({ title: "Covered", gap: null, fixes: [] });
  });

  it("labels national pay as national, and leaves out a figure that isn't about the major", () => {
    const pay = (source: string) => toCost(years, "", { matched: true, major: { cip_code: "26.01", name: "Biology", at_school: false, pay: { amount: 50000, basis: { source } } } }).pay;
    expect(pay("national_major")).toEqual({ amount: 50000, scope: "national" });
    expect(pay("school_major_modeled")).toEqual({ amount: 50000, scope: "college" });
    expect(pay("school_all_majors")).toBeNull();
    expect(pay("default")).toBeNull();
  });

  it("survives the cache, and a changed answer is refused", () => {
    const cost = toCost(years, "Amherst College", picked);
    expect(costSchema.parse(JSON.parse(JSON.stringify(cost)))).toEqual(cost);
    expect(() => toCost({ ...years, link: { url: "javascript:alert(1)", note: "" } }, "", picked)).toThrow();
    expect(() => toCost({ error: "no" }, "", picked)).toThrow();
  });
});
