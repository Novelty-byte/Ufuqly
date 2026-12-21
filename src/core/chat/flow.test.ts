import { describe, expect, it } from "vitest";
import type { Facts } from "./facts";
import { applyChip, nextQuestion, questionView, reAskView, summaryItems, type FlowContext, type ViewContext } from "./flow";

const boards = [
  { name: "FBISE", region: "Federal" },
  { name: "BIEK Karachi", region: "Sindh" },
  { name: "CAIE (Cambridge)", region: "International" },
];
const after = (turns = 1, clockKind: FlowContext["clockKind"] = "estimate"): ViewContext => ({ turns, clockKind, boards, today: "2026-12-22" });

const done: Facts = {
  birthYear: 2008,
  board: "FBISE",
  group: "pre_medical",
  stage: "class_12",
  marks: { basis: "part1", pct: 88, grades: null, unknown: false },
  countries: ["GB"],
  fields: ["medicine"],
  budget: "none",
  english: { test: "ielts", score: 6.5 },
};

describe("next question", () => {
  it("opens with the free question, then asks what is still missing, module by module", () => {
    expect(nextQuestion({}, after(0))).toBe("intro");
    expect(nextQuestion({}, after())).toBe("birthYear");
    expect(nextQuestion({ birthYear: 2008 }, after())).toBe("board");
    expect(nextQuestion({ birthYear: 2008, board: "FBISE", stage: "class_12" }, after())).toBe("group");
    expect(nextQuestion({ ...done, budget: undefined }, after())).toBe("budget");
    expect(nextQuestion(done, after())).toBe("summary");
  });

  it("asks citizenship only for Other, CAIE and Edexcel, as soon as the board is known", () => {
    expect(nextQuestion({ birthYear: 2008, board: "CAIE (Cambridge)" }, after())).toBe("citizenship");
    expect(nextQuestion({ ...done, board: "CAIE (Cambridge)", marks: { basis: "grades", pct: 85, grades: ["A"], unknown: false } }, after())).toBe("citizenship");
  });

  it("asks the result month for Other boards and boards without dates, never once the result is in hand", () => {
    const other: Facts = { birthYear: 2008, board: "Other", isPakistani: true, group: "ics", stage: "class_12" };
    expect(nextQuestion(other, after(1, null))).toBe("resultMonth");
    expect(nextQuestion({ ...other, board: "FBISE" }, after(1, "needs_month"))).toBe("resultMonth");
    expect(nextQuestion({ ...other, board: "FBISE" }, after(1, "estimate"))).toBe("marks");
    expect(nextQuestion({ ...other, stage: "finished" }, after(1, "in_hand"))).toBe("marks");
  });

  it("asks marks again when they don't fit the stage, and accepts I don't know", () => {
    const matric = { ...done, marks: { basis: "matric" as const, pct: 90, grades: null, unknown: false } };
    expect(nextQuestion(matric, after())).toBe("marks");
    expect(nextQuestion({ ...done, marks: { basis: null, pct: 90, grades: null, unknown: false } }, after())).toBe("summary");
    expect(nextQuestion({ ...done, marks: { basis: "part1", pct: null, grades: null, unknown: true } }, after())).toBe("summary");
  });

  it("asks the SAT only when the US is among her countries, or any country is fine", () => {
    expect(nextQuestion({ ...done, countries: ["US", "GB"] }, after())).toBe("sat");
    expect(nextQuestion({ ...done, countries: [] }, after())).toBe("sat");
    expect(nextQuestion({ ...done, countries: [], sat: null }, after())).toBe("summary");
  });

  it("puts a fact she is fixing first", () => {
    expect(nextQuestion(done, after(), "board")).toBe("board");
  });
});

describe("question views", () => {
  it("words stage chips for A-levels, and asks grades by stage", () => {
    const caie: Facts = { board: "CAIE (Cambridge)", stage: "class_11" };
    expect(questionView("stage", caie, after()).chips.map((c) => c.label)).toEqual(["AS year", "A2 year", "Finished A-levels"]);
    expect(questionView("marks", caie, after()).text).toBe("What were your O-level grades?");
    expect(questionView("marks", done, after()).text).toBe("What were your Part I marks, as a percentage?");
  });

  it("always has chips: boards by region plus Other, up to 5 countries, years for the birth year", () => {
    const board = questionView("board", {}, after());
    expect(board.chips.at(0)).toEqual({ value: "FBISE", label: "FBISE", group: "Federal" });
    expect(board.chips.at(-1)?.value).toBe("Other");
    expect(questionView("countries", {}, after())).toMatchObject({ multi: true, max: 5 });
    expect(questionView("birthYear", {}, after()).chips.map((c) => c.value)).toEqual(["2007", "2008", "2009", "2010", "2011", "prefer_not"]);
    expect(questionView("resultMonth", {}, after()).chips.slice(0, 2)).toEqual([
      { value: "2026-12", label: "Dec 2026" },
      { value: "2027-01", label: "Jan 2027" },
    ]);
  });

  it("asks a refused value again with the reason", () => {
    expect(reAskView({ fact: "marks", value: "140%", reason: "marks_over_100" }, done, after()).text).toBe(
      "Marks are out of 100. What were your Part I marks, as a percentage?",
    );
    const suggested = reAskView({ fact: "marks", value: "740%", reason: "marks_over_100", suggestion: 74 }, done, after());
    expect(suggested.text).toBe("Marks are out of 100. Did you mean 74%?");
    expect(suggested.chips[0]).toEqual({ value: "pct:74", label: "74%" });
    expect(reAskView({ fact: "countries", value: "6 countries", reason: "countries_max" }, done, after()).text).toBe(
      "You can pick up to 5 countries. Which 5 matter most?",
    );
  });

  it("lists only the facts that apply to her on the summary card", () => {
    const items = summaryItems({ ...done, isPakistani: false }, after());
    expect(items.map((i) => i.fact)).not.toContain("isPakistani");
    expect(items.find((i) => i.fact === "marks")).toEqual({ fact: "marks", label: "Marks", value: "88% in Part I" });
  });
});

describe("chips", () => {
  it("sets facts directly, through the same checks as typed answers", () => {
    expect(applyChip("board", "BIEK Karachi", {}, after())).toMatchObject({ valid: true, accepted: { board: "BIEK Karachi" }, label: "BIEK Karachi" });
    expect(applyChip("board", "Narnia", {}, after()).valid).toBe(false);
    expect(applyChip("marks", "dont_know", done, after()).accepted.marks).toEqual({ basis: "part1", pct: null, grades: null, unknown: true });
    expect(applyChip("marks", "pct:74", done, after()).accepted.marks?.pct).toBe(74);
    expect(applyChip("countries", ["GB", "TR"], {}, after())).toMatchObject({ accepted: { countries: ["GB", "TR"] }, label: "United Kingdom, Türkiye" });
    expect(applyChip("countries", ["US", "GB", "CA", "AU", "DE", "TR"], {}, after()).refused[0].reason).toBe("countries_max");
    expect(applyChip("english", "ielts:6.5", {}, after()).accepted.english).toEqual({ test: "ielts", score: 6.5 });
  });

  it("finishes on Looks right and opens a fact on its summary chip", () => {
    expect(applyChip("summary", "looks_right", done, after()).complete).toBe(true);
    expect(applyChip("summary", "fix:board", done, after()).fix).toBe("board");
    expect(applyChip("summary", "fix:password", done, after()).valid).toBe(false);
  });
});
