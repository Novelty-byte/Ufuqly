import { describe, expect, it } from "vitest";
import { countryMatches } from "../requirements";
import type { Facts } from "./facts";
import { recordCountryName, toFacts, toProfile, type ProfileColumns } from "./profile";

const ayesha: Facts = {
  birthYear: 2008,
  board: "FBISE",
  group: "pre_medical",
  stage: "class_12",
  marks: { basis: "part1", pct: 88, grades: null, unknown: false },
  countries: ["US", "GB", "HK"],
  fields: ["medicine"],
  budget: "1_to_5_lakh",
  english: { test: "ielts", score: 6.5 },
  sat: 1300,
};

describe("chat facts to profile columns", () => {
  it("maps a finished chat", () => {
    expect(toProfile(ayesha, "estimate")).toEqual({
      board: "FBISE",
      student_group: "pre_medical",
      stage: "class_12",
      marks_basis: "part1",
      marks_pct: 88,
      cgpa: null,
      is_pakistani: true,
      birth_year: 2008,
      expected_result_month: null,
      budget_pkr: 100_000,
      countries: ["USA", "UK", "Hong Kong"],
      fields: ["medicine"],
      tests: { ielts: 6.5, sat: 1300 },
    });
  });

  it("gives nothing while a question is still open", () => {
    expect(toProfile({}, null)).toBeNull();
    expect(toProfile({ ...ayesha, budget: undefined }, "estimate")).toBeNull();
    // Class 12 needs Part I marks, not Matric
    expect(toProfile({ ...ayesha, marks: { basis: "matric", pct: 90, grades: null, unknown: false } }, "estimate")).toBeNull();
    // the board has no dates, so the month is needed
    expect(toProfile(ayesha, "needs_month")).toBeNull();
  });

  it("saves the lower bound of each budget band", () => {
    const budget = (b: Facts["budget"]) => toProfile({ ...ayesha, budget: b }, "estimate")?.budget_pkr;
    expect([budget("none"), budget("1_to_5_lakh"), budget("5_to_15_lakh"), budget("15_lakh_plus")]).toEqual([0, 100_000, 500_000, 1_500_000]);
  });

  it("saves an unlisted board as null, with the student's month as the first of that month", () => {
    const other: Facts = { ...ayesha, board: "Other", isPakistani: false, resultMonth: "2027-08" };
    expect(toProfile(other, "student_estimate")).toMatchObject({ board: null, is_pakistani: false, expected_result_month: "2027-08-01" });
    // a month left over from before the student named a listed board isn't saved
    expect(toProfile({ ...ayesha, resultMonth: "2027-08" }, "estimate")?.expected_result_month).toBeNull();
  });

  it("counts students of Pakistani boards as Pakistani, even after an earlier answer for another board", () => {
    expect(toProfile({ ...ayesha, isPakistani: false }, "estimate")?.is_pakistani).toBe(true);
  });

  it("keeps skipped answers empty", () => {
    const skipped: Facts = {
      ...ayesha,
      birthYear: null,
      marks: { basis: null, pct: null, grades: null, unknown: true },
      countries: [],
      fields: [],
      english: null,
      sat: null,
    };
    expect(toProfile(skipped, "estimate")).toMatchObject({ birth_year: null, marks_basis: "part1", marks_pct: null, countries: [], fields: [], tests: {} });
  });

  it("saves the SAT only when the student is looking at the US", () => {
    expect(toProfile({ ...ayesha, countries: ["GB"] }, "estimate")?.tests).toEqual({ ielts: 6.5 });
  });

  it("reads a saved profile back into the same facts, so saving it again changes nothing", () => {
    const profiles = [
      toProfile(ayesha, "estimate"),
      toProfile({ ...ayesha, board: "Other", isPakistani: false, resultMonth: "2027-08", countries: ["EU", "TR"], budget: "none", english: null }, "student_estimate"),
      toProfile({ ...ayesha, birthYear: null, marks: { basis: null, pct: null, grades: null, unknown: true }, countries: [], fields: [], budget: "15_lakh_plus" }, "estimate"),
    ] as ProfileColumns[];
    for (const p of profiles) expect(toProfile(toFacts(p), p.board ? "estimate" : "student_estimate")).toEqual(p);
    expect(toFacts(profiles[1]).countries).toEqual(["EU", "TR"]);
  });

  it("saves a Master's applicant without a board, group or percentage", () => {
    const facts: Facts = { birthYear: 2004, stage: "bachelors", resultMonth: "2027-06", cgpa: 3.4, countries: [], fields: ["engineering"], budget: "none", english: null, sat: null };
    const profile = toProfile(facts, "student_estimate");
    expect(profile).toMatchObject({ stage: "bachelors", board: null, student_group: null, marks_basis: "cgpa", marks_pct: null, cgpa: 3.4, expected_result_month: "2027-06-01", is_pakistani: true });
    expect(toProfile({ ...facts, resultMonth: null, cgpa: null }, "in_hand")).toMatchObject({ marks_basis: "cgpa", cgpa: null, expected_result_month: null });
    expect(toProfile({ ...facts, cgpa: undefined }, "student_estimate")).toBeNull();
    if (profile) expect(toProfile(toFacts(profile), "student_estimate")).toEqual(profile);
  });

  it("asks a school student again when a finished degree was their answer", () => {
    const back: Facts = { ...ayesha, board: "Other", isPakistani: true, resultMonth: null };
    expect(toProfile(back, "needs_month")).toBeNull();
  });

  it("names countries the way the records do", () => {
    // [code, a country text from the scholarship records]
    const pairs = [
      ["US", "USA"],
      ["GB", "UK"],
      ["AE", "UAE"],
      ["HK", "Hong Kong"],
      ["TR", "Türkiye"],
      ["KR", "South Korea"],
      ["SA", "Saudi Arabia"],
      ["CN", "China"],
      ["TW", "Taiwan"],
      ["EU", "Multiple EU countries"],
      ["JP", "Multiple (partner universities in Japan, USA, UK, etc.)"],
    ];
    for (const [code, text] of pairs) expect(countryMatches(text, [recordCountryName(code)]), `${code} in "${text}"`).toBe(true);
    expect(countryMatches("China", [recordCountryName("HK")])).toBe(false);
  });
});

