import { messages } from "@/messages/en";
import { describe, expect, it } from "vitest";
import type { CompetitionRecord } from "./chat/records";
import { ageFits, classOf, competitionPage, fitsOf, forClass, isHackathon, nstcRoute, PAGE_SIZE, whoText, type CompetitionStudent } from "./compete";

const TODAY = "2026-12-23";
let n = 0;
const contest = (over: Partial<CompetitionRecord>): CompetitionRecord => ({
  kind: "competition", id: `c${++n}`, name: `Contest ${n}`, tier: "A", subject: null, runBy: null, country: "Pakistan", mode: "online", classes: "Class 9-12",
  maxAge: null, openDate: null, deadline: "2027-02-01", contestDates: null, entryFee: null, leadsTo: null, officialUrl: "https://example.org/", lastChecked: "2026-12-10", ...over,
});
const names = (all: CompetitionRecord[], filter: Partial<Parameters<typeof competitionPage>[1]> = {}) =>
  competitionPage(all, { tier: null, schoolClass: null, page: 0, ...filter }, TODAY).items.map((c) => c.name);

describe("who a contest is for", () => {
  it("reads the class range, and takes ages, All and Pre-college as Class 9 to 12", () => {
    expect([9, 10, 11, 12].map((c) => forClass("Class 9-11", c as 9))).toEqual([true, true, true, false]);
    expect(forClass("Class 11-12", 9)).toBe(false);
    expect(["Ages 13-18", "All", "All classes (8+ age)", "Pre-college students (open to all)"].every((t) => forClass(t, 10))).toBe(true);
    expect(forClass(null, 11)).toBe(false);
  });

  it("says who can enter without repeating the age", () => {
    expect(whoText({ classes: "Class 9-11", maxAge: 19 }, messages)).toBe("Class 9-11, up to age 19");
    expect(whoText({ classes: "Ages 13-18", maxAge: 18 }, messages)).toBe("Ages 13-18");
  });

  it("knows the class from the chat's answer", () => {
    expect([classOf("class_11"), classOf("class_12"), classOf("finished"), classOf(null)]).toEqual([11, 12, null, null]);
  });
});

describe("the list", () => {
  const all = [
    contest({ name: "other class", classes: "Class 9-10", tier: "S" }),
    contest({ name: "closed S", tier: "S", deadline: "2026-01-31" }),
    contest({ name: "open C", tier: "C" }),
    contest({ name: "open A later", deadline: "2027-03-01" }),
    contest({ name: "open A soon", deadline: "2027-01-10" }),
    contest({ name: "today", tier: "B", deadline: TODAY }),
  ];

  it("puts the student's class first, then what is still open, then the tier, then the deadline", () => {
    expect(names(all, { schoolClass: 12 })).toEqual(["open A soon", "open A later", "today", "open C", "closed S", "other class"]);
    expect(names(all)).toEqual(["other class", "open A soon", "open A later", "today", "open C", "closed S"]);
  });

  it("filters by tier", () => {
    expect(names(all, { tier: "S", schoolClass: 12 })).toEqual(["closed S", "other class"]);
  });

  it("gives one page at a time, with nothing repeated or missed", () => {
    const many = Array.from({ length: PAGE_SIZE * 2 + 3 }, () => contest({}));
    const pages = [0, 1, 2, 3].map((page) => competitionPage(many, { tier: null, schoolClass: 11, page }, TODAY));
    expect(pages.map((p) => [p.items.length, p.more, p.total])).toEqual([[8, true, 19], [8, true, 19], [3, false, 19], [0, false, 19]]);
    expect(new Set(pages.flatMap((p) => p.items.map((c) => c.id))).size).toBe(19);
  });
});

describe("what fits the student", () => {
  const engineer: CompetitionStudent = { stage: "class_12", birthYear: 2008, group: "pre_engineering", fields: ["computer_science"] };
  const groups = (all: CompetitionRecord[], student: CompetitionStudent | null, schoolClass: 11 | 12 | null = 12) =>
    competitionPage(all, { tier: null, schoolClass, page: 0, student }, TODAY).items.map((c) => [c.name, c.group]);

  it("knows a contest's subjects from its own words", () => {
    const fits = (subject: string, over: Partial<CompetitionStudent> = {}) => fitsOf({ name: "Contest", subject }, { ...engineer, ...over });
    expect(fits("Mathematics, Computer Science")).toEqual(["pre_engineering", "computer_science"]);
    expect(fits("Mathematics")).toEqual(["pre_engineering"]);
    expect(fits("App development")).toEqual(["computer_science"]);
    expect(fits("Physics")).toEqual(["pre_engineering"]);
    expect(fits("Computer Science", { group: "pre_medical", fields: [] })).toEqual([]);
    expect(fits("Genetics (essay)", { group: "pre_medical", fields: ["law"] })).toEqual(["pre_medical", "law"]);
    expect(fits("Investing and finance", { group: "commerce", fields: ["economics"] })).toEqual(["commerce", "economics"]);
    expect(fits("Photography")).toEqual([]);
    expect(fits("Entrepreneurship, Business Innovation, Social Innovation")).toEqual([]);
  });

  it("puts what they want to study first, then their group, then the rest they can enter", () => {
    const all = [
      contest({ name: "essay", subject: "Essay writing", tier: "S" }),
      contest({ name: "physics", subject: "Physics", tier: "S" }),
      contest({ name: "coding", subject: "Computer Science", tier: "C" }),
      contest({ name: "maths", subject: "Mathematics", tier: "C" }),
      contest({ name: "closed maths", subject: "Mathematics", deadline: "2026-12-01" }),
      contest({ name: "too old", subject: "Mathematics", classes: "Ages 13-17", maxAge: 17 }),
    ];
    expect(groups(all, { ...engineer, birthYear: 2006 })).toEqual([["coding", "you"], ["physics", "you"], ["maths", "you"], ["essay", "open"], ["closed maths", "closed"]]);
  });

  it("leaves school contests out for a student who has finished, and keeps those that go by age or take everyone", () => {
    const all = [contest({ name: "class", classes: "Class 9-12" }), contest({ name: "pupils", classes: "School students, ages 13-19", maxAge: 19 }), contest({ name: "ages", classes: "Ages 13 and over" }), contest({ name: "all", classes: "All" }), contest({ name: "both", classes: "Class 9-12 (university students also eligible)" })];
    const got = Object.fromEntries(groups(all, { ...engineer, stage: "finished" }, null));
    expect(got).toEqual({ ages: "open", all: "open", both: "open" });
  });

  it("forgets the profile when the student looks at another class", () => {
    expect(groups([contest({ name: "maths", subject: "Mathematics" })], engineer, 11)).toEqual([["maths", "open"]]);
    expect(groups([contest({ name: "maths", subject: "Mathematics" })], null)).toEqual([["maths", "open"]]);
  });

  it("reads age limits with only a birth year", () => {
    expect(ageFits("Ages 13-18", 18, "2027-01-18", 2008)).toBe(true);
    expect(ageFits("Ages 13-18", 18, "2027-01-18", 2007)).toBe(false);
    expect(ageFits("Ages 13 and over", null, "2027-01-18", 1999)).toBe(true);
    expect(ageFits("Ages 13-18", 18, "2027-01-18", null)).toBe(true);
  });
});

describe("hackathons", () => {
  const student = (group: CompetitionStudent["group"], fields: CompetitionStudent["fields"] = []): CompetitionStudent => ({ stage: "class_12", birthYear: 2008, group, fields });
  const all = [
    contest({ name: "Open Hacks", subject: "Hackathon: build anything" }),
    contest({ name: "Care Hacks", subject: "Hackathon: healthcare and medicine" }),
    contest({ name: "Money Hacks", subject: "Hackathon: Fintech, Machine Learning/AI" }),
    contest({ name: "Science Hacks", subject: "Hackathon: STEM" }),
  ];
  const shown = (who: CompetitionStudent, hackathons = true) => competitionPage(all, { tier: null, schoolClass: 12, page: 0, hackathons, student: who }, TODAY).items.map((c) => c.name).sort();

  it("shows any of them to engineering and computer science students", () => {
    const every = ["Care Hacks", "Money Hacks", "Open Hacks", "Science Hacks"];
    expect(shown(student("pre_engineering"))).toEqual(every);
    expect(shown(student("ics"))).toEqual(every);
    expect(shown(student("pre_medical", ["computer_science"]))).toEqual(every);
  });

  it("shows the others only those about their subjects, with the filter on or off", () => {
    expect(shown(student("pre_medical", ["medicine"]))).toEqual(["Care Hacks"]);
    expect(shown(student("pre_medical", ["medicine"]), false)).toEqual(["Care Hacks"]);
    expect(shown(student("commerce", ["business"]))).toEqual(["Money Hacks"]);
    expect(shown(student("humanities"))).toEqual([]);
  });

  it("knows one by its name or subject", () => {
    expect([{ name: "Syntax Hacks 2026", subject: null }, { name: "SunnyHacks", subject: null }, { name: "checkpoint 01", subject: "Hackathon: games" }].every(isHackathon)).toBe(true);
    expect(isHackathon({ name: "Euclid Mathematics Contest", subject: "Mathematics" })).toBe(false);
  });

  it("filters to them", () => {
    expect(names([contest({ name: "Cosmo Hacks" }), contest({ name: "maths" })], { hackathons: true })).toEqual(["Cosmo Hacks"]);
  });
});

describe("the NSTC route", () => {
  it("joins the four tests into one route", () => {
    const nstc = (subject: string, short: string) => contest({ name: `NSTC (National Science Talent Contest): ${subject}`, subject, leadsTo: `Pakistan team selection for ${short}`, tier: "S" });
    const route = nstcRoute([contest({}), nstc("Physics", "IPhO"), nstc("Biology", "IBO")]);
    expect(route?.olympiads).toEqual([{ subject: "Biology", short: "IBO" }, { subject: "Physics", short: "IPhO" }]);
    expect(nstcRoute([contest({})])).toBeNull();

    // Class 9 to 11, up to 19, and a science student
    const rows = [{ ...nstc("Physics", "IPhO"), classes: "Class 9-11", maxAge: 19 }, { ...nstc("Biology", "IBO"), classes: "Class 9-11", maxAge: 19 }];
    const seen = (over: Partial<CompetitionStudent>) => nstcRoute(rows, { stage: "class_11", birthYear: 2010, group: "pre_medical", fields: [], ...over }) !== null;
    expect(seen({})).toBe(true);
    expect(seen({ group: "ics" })).toBe(true);
    expect(seen({ stage: "class_12" })).toBe(false);
    expect(seen({ stage: "finished" })).toBe(false);
    expect(seen({ birthYear: 2004 })).toBe(false);
    expect(seen({ group: "commerce" })).toBe(false);
    expect(nstcRoute(rows)).not.toBeNull();
  });
});
