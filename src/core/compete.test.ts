import { messages } from "@/messages/en";
import { describe, expect, it } from "vitest";
import type { CompetitionRecord } from "./chat/records";
import { classOf, competitionPage, forClass, nstcRoute, PAGE_SIZE, whoText } from "./compete";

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

describe("the NSTC route", () => {
  it("joins the four tests into one route", () => {
    const nstc = (subject: string, short: string) => contest({ name: `NSTC (National Science Talent Contest): ${subject}`, subject, leadsTo: `Pakistan team selection for ${short}`, tier: "S" });
    const route = nstcRoute([contest({}), nstc("Physics", "IPhO"), nstc("Biology", "IBO")]);
    expect(route?.olympiads).toEqual([{ subject: "Biology", short: "IBO" }, { subject: "Physics", short: "IPhO" }]);
    expect(nstcRoute([contest({})])).toBeNull();
  });
});
