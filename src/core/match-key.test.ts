import { describe, expect, it } from "vitest";
import { devpostMatchKey, matchKey, normalizeKeyPart } from "./match-key";

describe("normalizeKeyPart", () => {
  it("gives the notes' example the same key with and without accents, year and filler word", () => {
    expect(normalizeKeyPart("Türkiye Bursları Scholarship 2027")).toBe(normalizeKeyPart("Turkiye Burslari"));
    expect(normalizeKeyPart("Turkiye Burslari")).toBe("turkiye burslari");
  });

  it("removes academic years, punctuation and every filler word", () => {
    expect(normalizeKeyPart("Chevening Scholarships 2026-27")).toBe("chevening");
    expect(normalizeKeyPart("Erasmus Mundus (Joint Master's) Programme 2026/2027")).toBe("erasmus mundus joint master s");
    expect(normalizeKeyPart("KAUST Gifted Student Program — Award")).toBe("kaust gifted student");
  });

  it("keeps numbers that are not years", () => {
    expect(normalizeKeyPart("Top 100 Talent Award")).toBe("top 100 talent");
  });
});

describe("matchKey", () => {
  it("joins provider, name and level", () => {
    expect(matchKey({ provider: "Government of Türkiye", name: "Türkiye Bursları", level: "both" })).toBe(
      "government of turkiye|turkiye burslari|both",
    );
  });

  it("gives the same key when only spelling details differ", () => {
    const a = matchKey({ provider: "DAAD", name: "DAAD EPOS Scholarship 2027", level: "masters" });
    const b = matchKey({ provider: "daad", name: "DAAD EPOS", level: "masters" });
    expect(a).toBe(b);
  });

  it("keeps different levels apart", () => {
    const bachelors = matchKey({ provider: "X", name: "Y", level: "bachelors" });
    expect(bachelors).not.toBe(matchKey({ provider: "X", name: "Y", level: "masters" }));
  });
});

describe("devpostMatchKey", () => {
  it("uses the Devpost id", () => {
    expect(devpostMatchKey(12345)).toBe("devpost:12345");
  });
});
