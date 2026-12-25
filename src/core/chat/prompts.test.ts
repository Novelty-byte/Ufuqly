import { describe, expect, it } from "vitest";
import { call1Schema, geminiSchema, matchBoard, toRawFacts } from "./prompts";

const boards = ["FBISE", "BIEK Karachi", "BISE Lahore", "CAIE (Cambridge)"];

describe("call 1 output", () => {
  it("turns name/value pairs into raw facts, keeping impossible numbers for code to refuse", () => {
    const raw = toRawFacts(
      [
        { name: "board", value: "BIEK Karachi" },
        { name: "marks_percent", value: "140%" },
        { name: "country", value: "GB" },
        { name: "country", value: "TR, US" },
        { name: "grade", value: "A*" },
        { name: "pakistani", value: "true" },
        { name: "ielts", value: "six" },
      ],
      boards,
    );
    expect(raw).toEqual({ board: "BIEK Karachi", marks_percent: 140, countries: ["GB", "TR", "US"], grades: ["A*"], pakistani: true });
  });

  it("drops what the student only asks about", () => {
    expect(toRawFacts([{ name: "asked_about", value: "GB" }, { name: "asked_about", value: "6.5" }, { name: "marks_percent", value: "91" }], boards)).toEqual({ marks_percent: 91 });
  });

  it("matches board names loosely but never guesses between two", () => {
    expect(matchBoard("biek karachi", boards)).toBe("BIEK Karachi");
    expect(matchBoard("Lahore", boards)).toBe("BISE Lahore");
    expect(matchBoard("other", boards)).toBe("Other");
    expect(matchBoard("BISE", boards)).toBeUndefined();
  });

  it("sends Gemini a schema with every property required and no $schema key", () => {
    const json = geminiSchema(call1Schema) as { required: string[]; $schema?: string };
    expect(json.$schema).toBeUndefined();
    expect(json.required).toEqual(["kind", "asks_about", "confidence", "facts"]);
  });
});
