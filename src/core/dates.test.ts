import { describe, expect, it } from "vitest";
import { addDays, daysBetween, endOfMonth, karachiToday, moveToYear } from "./dates";

describe("dates", () => {
  it("uses Pakistan's date, not the server's (UTC+5)", () => {
    expect(karachiToday(new Date("2026-12-22T18:59:00Z"))).toBe("2026-12-22");
    expect(karachiToday(new Date("2026-12-22T19:00:00Z"))).toBe("2026-12-23");
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("counts days between dates", () => {
    expect(daysBetween("2026-05-20", "2026-07-31")).toBe(72);
    expect(daysBetween("2026-07-31", "2026-05-20")).toBe(-72);
  });

  it("moves a date to another year, keeping day and month", () => {
    expect(moveToYear("2026-09-23", 2028)).toBe("2028-09-23");
    expect(moveToYear("2028-02-29", 2027)).toBe("2027-02-28");
  });

  it("finds the end of a month", () => {
    expect(endOfMonth("2027-07-01")).toBe("2027-07-31");
    expect(endOfMonth("2028-02-01")).toBe("2028-02-29");
  });
});
