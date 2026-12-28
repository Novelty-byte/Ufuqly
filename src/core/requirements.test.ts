import { describe, expect, it } from "vitest";
import { choseUs, countryMatches, fieldFit, groupAllows, parseGroupRule, parseTests, testStatus } from "./requirements";

describe("groups allowed", () => {
  it("'Any …' is open, whatever the bracket says", () => {
    expect(parseGroupRule("Any")).toEqual({ open: true });
    expect(parseGroupRule("Any (science track for science programmes)")).toEqual({ open: true });
    expect(parseGroupRule(null)).toEqual({ open: true });
  });

  it("reads the groups named before any bracket", () => {
    const rule = parseGroupRule("Pre-Engineering / ICS (strong Maths) for undergraduate");
    expect(groupAllows(rule, { group: "ics", aLevel: false })).toBe(true);
    expect(groupAllows(rule, { group: "commerce", aLevel: false })).toBe(false);
    expect(groupAllows(rule, { group: "pre_medical", aLevel: false })).toBe(false);
  });

  it("'science' means the science groups", () => {
    const rule = parseGroupRule("Pre-Engineering / science (Engineering, Computing, Science, Business)");
    expect(groupAllows(rule, { group: "pre_medical", aLevel: false })).toBe(true);
    expect(groupAllows(rule, { group: "humanities", aLevel: false })).toBe(false);
  });

  it("A-level-only records exclude HSSC students", () => {
    const rule = parseGroupRule("A-Level students (Pakistani HSSC is not on the qualification list)");
    expect(groupAllows(rule, { group: "pre_engineering", aLevel: false })).toBe(false);
    expect(groupAllows(rule, { group: null, aLevel: true })).toBe(true);
  });

  it("never excludes when the text can't be read, or the student's group isn't known", () => {
    expect(parseGroupRule("Students with strong results")).toEqual({ open: true });
    expect(groupAllows(parseGroupRule("Pre-Engineering"), { group: null, aLevel: false })).toBe(true);
  });
});

describe("fields of study", () => {
  it("'Any' is open, and 'Any except …' excludes only when every field the student wants is excluded", () => {
    expect(fieldFit("Any", ["law"])).toBe("open");
    const except = "Any except Medicine, Dental Medicine and Pharmacy";
    expect(fieldFit(except, ["medicine"])).toBe("excluded");
    expect(fieldFit(except, ["medicine", "engineering"])).toBe("open");
  });

  it("matches named fields, and tells 'other fields' apart from text it can't read", () => {
    const ai = "Artificial Intelligence, Computer Science, Machine Learning, Robotics";
    expect(fieldFit(ai, ["computer_science"])).toBe("match");
    expect(fieldFit(ai, ["law"])).toBe("no_match");
    expect(fieldFit("Programmes open to external scholars (see the university's list)", ["law"])).toBe("unknown");
    expect(fieldFit("Engineering, Computing", [])).toBe("no_preference");
  });

  it("'Computer Science' is not a natural science", () => {
    expect(fieldFit("Computer Science, Data Science", ["natural_sciences"])).toBe("no_match");
    expect(fieldFit("Natural sciences, engineering", ["natural_sciences"])).toBe("match");
  });
});

describe("countries", () => {
  it("matches names, aliases and lists, with or without accents", () => {
    expect(countryMatches("USA", ["United States"])).toBe(true);
    expect(countryMatches("Multiple (UK, USA, Japan, Sweden)", ["Japan"])).toBe(true);
    expect(countryMatches("Türkiye", ["Turkey"])).toBe(true);
    expect(countryMatches("South Korea", ["Korea"])).toBe(true);
    expect(countryMatches("UAE", ["UK"])).toBe(false);
  });

  it("Europe covers single European countries and the UK, but not Türkiye", () => {
    for (const country of ["Germany", "Hungary", "Italy", "Switzerland", "Romania", "UK", "Multiple EU countries", "Multiple (UK, USA, Japan, Sweden)"]) {
      expect(countryMatches(country, ["Europe"]), country).toBe(true);
    }
    for (const country of ["Türkiye", "USA", "Saudi Arabia"]) expect(countryMatches(country, ["Europe"]), country).toBe(false);
    expect(countryMatches("Germany", ["Italy"])).toBe(false);
  });

  it("US costs are for students who chose the US, or any country", () => {
    expect([["Australia"], ["UK", "Europe"], ["Türkiye", "USA"], []].map((countries) => choseUs(countries))).toEqual([false, false, true, true]);
  });
});

describe("tests needed", () => {
  it("splits on ';' and reads alternatives, scores and 'if needed'", () => {
    const reqs = parseTests("SAT or ACT; English test if needed");
    expect(reqs).toHaveLength(2);
    expect(reqs[0]).toMatchObject({ anyOf: [{ test: "sat" }, { test: "act" }], conditional: false });
    expect(reqs[1].conditional).toBe(true);
    expect(reqs[1].anyOf.map((a) => a.test)).toEqual(["ielts", "toefl", "pte", "duolingo"]);
  });

  it("skips 'none' and 'test-optional' parts and text that names no test", () => {
    expect(parseTests("none required (TOPIK/English scores give bonus points)")).toEqual([]);
    expect(parseTests("Test-optional (SAT/ACT not required); English test if needed")).toHaveLength(1);
    expect(parseTests("As set by the university")).toEqual([]);
  });

  it("reads minimum scores", () => {
    expect(parseTests("Admissions tests where required; IELTS 7.5 or equivalent")).toEqual([
      { anyOf: [{ test: "ielts", minScore: 7.5 }], conditional: false, text: "IELTS 7.5 or equivalent" },
    ]);
    expect(parseTests("USAT 50/100 (Bachelor's) or HAT 50/100 (Master's/PhD)")[0].anyOf).toEqual([
      { test: "usat", minScore: 50 },
      { test: "hat", minScore: 50 },
    ]);
  });

  it("reads a minimum score with words between it and the test's name, or in front of it", () => {
    const score = (text: string) => parseTests(text)[0].anyOf;
    expect(score("TOEFL iBT 90")).toEqual([{ test: "toefl", minScore: 90 }]);
    expect(score("IELTS Academic 6.5")).toEqual([{ test: "ielts", minScore: 6.5 }]);
    expect(score("IELTS: 6.5")).toEqual([{ test: "ielts", minScore: 6.5 }]);
    expect(score("IELTS (Academic) minimum overall band of 6.5")).toEqual([{ test: "ielts", minScore: 6.5 }]);
    expect(score("minimum 6.5 in IELTS")).toEqual([{ test: "ielts", minScore: 6.5 }]);
    expect(score("IELTS 6.5 or TOEFL iBT 90")).toEqual([{ test: "ielts", minScore: 6.5 }, { test: "toefl", minScore: 90 }]);
  });

  it("never takes another number for a score", () => {
    const score = (text: string) => parseTests(text)[0].anyOf;
    expect(score("IELTS or TOEFL iBT 90")).toEqual([{ test: "ielts", minScore: null }, { test: "toefl", minScore: 90 }]);
    expect(score("IELTS taken after 2025")).toEqual([{ test: "ielts", minScore: null }]);
    expect(score("IELTS, valid for 2 years")).toEqual([{ test: "ielts", minScore: null }]);
    expect(score("IELTS (no band below 6)")).toEqual([{ test: "ielts", minScore: null }]);
  });

  it("compares with the student's own tests", () => {
    const [ielts] = parseTests("IELTS 7.5");
    expect(testStatus(ielts, { ielts: 8 })).toBe("met");
    expect(testStatus(ielts, { ielts: 7 })).toBe("score_low");
    expect(testStatus(ielts, {})).toBe("missing");
    const [english] = parseTests("English test if needed");
    expect(testStatus(english, {})).toBe("maybe");
    expect(testStatus(english, { toefl: 95 })).toBe("met");
  });
});
