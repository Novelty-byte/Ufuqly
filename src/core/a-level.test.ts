import { describe, expect, it } from "vitest";
import { aLevelPercent, gradePercent } from "./a-level";

describe("A-level grades to a percentage (IBCC table)", () => {
  it("all A gives 85", () => {
    expect(aLevelPercent(["A", "A", "A"])).toBe(85);
  });

  it("A* counts as 90", () => {
    expect(gradePercent("A*")).toBe(90);
    expect(aLevelPercent(["A*", "A", "B"])).toBe(83.33);
  });

  it("an unknown grade gives no estimate (so the marks filter is skipped)", () => {
    expect(aLevelPercent(["A", "F"])).toBeNull();
    expect(aLevelPercent(["A", "U"])).toBeNull();
    expect(aLevelPercent(["1"])).toBeNull();
    expect(aLevelPercent([])).toBeNull();
  });

  it("a 9–1 grade converts by the second table", () => {
    expect(aLevelPercent(["8", "7", "6"])).toBe(82);
    expect(gradePercent("9")).toBe(90);
    expect(gradePercent("2")).toBe(40);
  });

  it("reads grades case- and space-insensitively", () => {
    expect(aLevelPercent([" a* ", "b"])).toBe(82.5);
  });
});
