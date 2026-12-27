import { messages } from "@/messages/en";
import { describe, expect, it } from "vitest";
import { applyFacts, asksCitizenship, checkFacts, describeFact, normalizeGrade, requiredBasis, validResultMonth, type Facts, type RawFacts } from "./facts";

const boards = ["FBISE", "BIEK Karachi", "BISE Lahore", "CAIE (Cambridge)", "Pearson Edexcel"];
const today = "2026-12-22";
const check = (raw: RawFacts, facts: Facts = {}) => checkFacts(raw, { boards, today, facts });
const class12: Facts = { board: "FBISE", stage: "class_12" };

describe("marks", () => {
  it("keeps a percentage and takes the exam from the stage when none is named", () => {
    expect(check({ marks_percent: 88 }, class12).accepted.marks).toEqual({ basis: "part1", pct: 88, grades: null, unknown: false });
    expect(check({ marks_percent: 90, marks_exam: "matric" }, class12).accepted.marks?.basis).toBe("matric");
  });

  it("saves a Class 12 student's percentage as Part I marks, even when it was read as the final ones: that result isn't out yet", () => {
    const part1 = { basis: "part1", pct: 85, grades: null, unknown: false };
    expect(check({ marks_percent: 85, marks_exam: "part2" }, class12).accepted.marks).toEqual(part1);
    expect(check({ class: "class_12", marks_percent: 85, marks_exam: "part2" }, { board: "FBISE" }).accepted.marks).toEqual(part1); // both in one message
    expect(check({ marks_percent: 85, marks_exam: "part2" }, { board: "FBISE", stage: "finished" }).accepted.marks?.basis).toBe("final");
  });

  it("refuses 140% with the reason and no guess, and offers 74% for 740%", () => {
    expect(check({ marks_percent: 140 }, class12)).toEqual({
      accepted: {},
      refused: [{ fact: "marks", value: "140%", reason: "marks_over_100", suggestion: undefined }],
    });
    expect(check({ marks_percent: 740 }, class12).refused[0].suggestion).toBe(74);
    expect(check({ marks_percent: -5 }, class12).refused[0].reason).toBe("marks_negative");
  });

  it("turns marks out of a total into a percentage, and refuses more than the total", () => {
    expect(check({ marks_obtained: 950, marks_total: 1100, marks_exam: "matric" }).accepted.marks).toEqual({ basis: "matric", pct: 86.36, grades: null, unknown: false });
    expect(check({ marks_obtained: 600, marks_total: 550 }, class12).refused[0].reason).toBe("marks_over_total");
    expect(check({ marks_obtained: 82 }, class12).accepted.marks?.pct).toBe(82);
  });

  it("converts A-level grades with the IBCC table, and refuses grades from a Pakistani board", () => {
    const caie: Facts = { board: "CAIE (Cambridge)", stage: "class_12" };
    expect(check({ grades: ["a*", "A", "B"] }, caie).accepted.marks).toEqual({ basis: "grades", pct: 83.33, grades: ["A*", "A", "B"], unknown: false });
    expect(check({ grades: ["A", "Z"] }, caie).refused[0].reason).toBe("grades_invalid");
    expect(check({ grades: ["A", "B"] }, class12).refused[0].reason).toBe("marks_need_percent");
    expect(normalizeGrade(" a star ")).toBe("A*");
  });

  it("asks for marks by stage, and grades on A-level boards", () => {
    expect(requiredBasis({})).toBeNull();
    expect(requiredBasis({ stage: "class_11", board: "FBISE" })).toBe("matric");
    expect(requiredBasis({ stage: "finished", board: "BISE Lahore" })).toBe("final");
    expect(requiredBasis({ stage: "class_11", board: "Pearson Edexcel" })).toBe("grades");
  });
});

describe("other facts", () => {
  it("checks the birth year, and turns an age into one", () => {
    expect(check({ birth_year: 2008 }).accepted.birthYear).toBe(2008);
    expect(check({ age: 17 }).accepted.birthYear).toBe(2009);
    expect(check({ birth_year: 2019 }).refused[0]).toEqual({ fact: "birthYear", value: "2019", reason: "birth_year" });
    expect(check({ birth_year: 1975 }).refused).toHaveLength(1);
  });

  it("keeps only boards in the list, or Other", () => {
    expect(check({ board: "BIEK Karachi" }).accepted.board).toBe("BIEK Karachi");
    expect(check({ board: "Other" }).accepted.board).toBe("Other");
    expect(check({ board: "BISE Narnia" }).accepted).toEqual({});
  });

  it("adds a country or subject to the earlier ones when the student says also", () => {
    const facts = { countries: ["GB", "TR"], fields: ["medicine" as const] };
    const add = (raw: RawFacts, known: Facts = facts) => checkFacts({ adds: true, ...raw }, { boards: [], today: "2026-12-22", facts: known });
    expect(add({ countries: ["DE"] }).accepted.countries).toEqual(["GB", "TR", "DE"]);
    expect(add({ countries: ["GB"] }).accepted.countries).toEqual(["GB", "TR"]);
    expect(add({ fields: ["engineering"] }).accepted.fields).toEqual(["medicine", "engineering"]);
    // nothing said before, or anywhere is already fine
    expect(add({ countries: ["DE"] }, {}).accepted.countries).toEqual(["DE"]);
    expect(add({ countries: ["DE"] }, { countries: [] }).accepted.countries).toEqual([]);
    expect(add({ countries: ["DE"] }, { countries: ["US", "GB", "CA", "AU", "TR"] }).refused[0].reason).toBe("countries_max");
    // without "also" the new list replaces the old one
    expect(checkFacts({ countries: ["DE"] }, { boards: [], today: "2026-12-22", facts }).accepted.countries).toEqual(["DE"]);
  });
  it("allows up to 5 countries; any country is an empty list", () => {
    expect(check({ countries: ["gb", "TR", "XX"] }).accepted.countries).toEqual(["GB", "TR"]);
    expect(check({ countries: ["US", "GB", "CA", "AU", "DE", "TR"] }).refused[0].reason).toBe("countries_max");
    expect(check({ any_country: true, countries: ["US"] }).accepted.countries).toEqual([]);
  });

  it("keeps known fields; not sure is an empty list", () => {
    expect(check({ fields: ["medicine", "astrology"] }).accepted.fields).toEqual(["medicine"]);
    expect(check({ any_field: true }).accepted.fields).toEqual([]);
  });

  it("checks test scores against each test's scale", () => {
    expect(check({ ielts: 6.5 }).accepted.english).toEqual({ test: "ielts", score: 6.5 });
    expect(check({ ielts: 6.3 }).refused[0]).toEqual({ fact: "english", value: "IELTS 6.3", reason: "score_range", test: "ielts" });
    expect(check({ ielts: 12 }).refused).toHaveLength(1);
    expect(check({ toefl: 95 }).accepted.english).toEqual({ test: "toefl", score: 95 });
    expect(check({ sat: 1450 }).accepted.sat).toBe(1450);
    expect(check({ sat: 2400 }).refused[0].fact).toBe("sat");
    expect(check({ no_english_test: true, no_sat: true }).accepted).toEqual({ english: null, sat: null });
  });

  it("takes a result month from now to 30 months ahead", () => {
    expect(validResultMonth("2027-07", today)).toBe(true);
    expect(validResultMonth("2026-12", today)).toBe(true);
    expect(validResultMonth("2026-11", today)).toBe(false);
    expect(validResultMonth("2029-07", today)).toBe(false);
    expect(validResultMonth("2027-13", today)).toBe(false);
  });

  it("asks citizenship only for Other, CAIE and Edexcel", () => {
    expect([undefined, "FBISE", "Other", "CAIE (Cambridge)", "Pearson Edexcel"].map(asksCitizenship)).toEqual([false, false, true, true, true]);
  });
});

describe("storing facts", () => {
  it("marks a different earlier value as a correction, and stores nulls", () => {
    const { facts, changed } = applyFacts({ board: "BIEK Karachi", stage: "class_12" }, { board: "FBISE", stage: "class_12", english: null });
    expect(facts).toEqual({ board: "FBISE", stage: "class_12", english: null });
    expect(changed).toEqual(["board"]);
  });

  it("writes short phrases for replies and the summary card", () => {
    const facts: Facts = {
      board: "CAIE (Cambridge)",
      stage: "class_12",
      marks: { basis: "grades", pct: 83.33, grades: ["A*", "A", "B"], unknown: false },
      countries: ["GB", "TR"],
      budget: "none",
      english: null,
    };
    expect(describeFact("stage", facts, messages)).toBe("A2 year");
    expect(describeFact("marks", facts, messages)).toBe("grades A* A B (about 83.33%)");
    expect(describeFact("countries", facts, messages)).toBe("United Kingdom and Türkiye");
    expect(describeFact("budget", facts, messages)).toBe("Nothing, I need full funding");
    expect(describeFact("english", facts, messages)).toBe("no English test score yet");
    expect(describeFact("sat", facts, messages)).toBeNull();
    expect(describeFact("marks", { marks: { basis: "part1", pct: 88, grades: null, unknown: false } }, messages)).toBe("88% in Part I");
  });
});
