import { describe, expect, it } from "vitest";
import { away, front, pose } from "./wheel";

describe("the service cards' wheel", () => {
  it("loops both ways", () => {
    expect([0, 1, 2, 3, 4].map((i) => away(i, 0, 5))).toEqual([0, 1, 2, -2, -1]);
    expect(away(0, 4, 5)).toBe(1);
    expect(away(4, -1, 5)).toBe(0);
    expect([front(5, 5), front(-1, 5), front(12, 5), front(-6, 5)]).toEqual([0, 4, 2, 4]);
  });
  it("stands the front card upright and shows the backs of the next and the one before", () => {
    expect(pose(0, 0, 5)).toMatchObject({ dim: 1, shown: true });
    expect(pose(0, 0, 5).transform).toContain("rotate(0.00deg) rotateY(0.00deg)");
    expect(pose(1, 0, 5).transform).toContain("rotateY(180.00deg)");
    expect(pose(4, 0, 5).transform).toContain("rotateY(-180.00deg)");
    expect([1, 4].map((i) => pose(i, 0, 5).dim)).toEqual([0.45, 0.45]);
  });
  it("hides the cards behind the wheel", () => {
    expect([2, 3].map((i) => pose(i, 0, 5).shown)).toEqual([false, false]);
  });
});
