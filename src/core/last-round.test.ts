import { describe, expect, it } from "vitest";
import { boardDates } from "@/messages/shared";
import { closedRound, lastRound, SAUDI_ROUND } from "./last-round";

const on = (resultDate: string) => lastRound(resultDate, SAUDI_ROUND.deadline);

describe("a board's result against a closed round", () => {
  it("gives the feature plan's table for 6 October 2026", () => {
    expect(on("2026-07-31")).toEqual({ papersFrom: "2026-08-21", papersTo: "2026-09-11", verdict: "ready" });
    expect(on("2026-09-09")).toEqual({ papersFrom: "2026-09-30", papersTo: "2026-10-21", verdict: "tight" });
    expect(on("2026-09-23")).toEqual({ papersFrom: "2026-10-14", papersTo: "2026-11-04", verdict: "late" });
  });

  it("counts papers that arrive on the closing day itself as in time", () => {
    expect(on("2026-08-25").verdict).toBe("ready"); // 42 days
    expect(on("2026-08-26").verdict).toBe("tight");
    expect(on("2026-09-15").verdict).toBe("tight"); // 21 days
    expect(on("2026-09-16").verdict).toBe("late");
  });

  it("tells a student about a closed round only where their final result decided it", () => {
    const record = { result_rule: "final_required" as const, deadline: "2026-10-06" };
    expect(closedRound(record, "2026-09-23", "2026-12-25")).toBe("late");
    expect(closedRound(record, "2026-07-31", "2026-12-25")).toBe("ready");
    expect(closedRound(record, undefined, "2026-12-25")).toBeNull();
    expect(closedRound(record, "2026-09-23", "2026-10-01")).toBeNull(); // still open
    expect(closedRound(record, "2025-09-18", "2026-12-25")).toBeNull(); // another year's result
    expect(closedRound({ ...record, result_rule: "provisional_ok" }, "2026-09-23", "2026-12-25")).toBeNull();
  });

  it("has an answer for every board on the landing page", () => {
    expect(Object.fromEntries(boardDates.map((b) => [b.name, on(b.date).verdict]))).toEqual({ Quetta: "ready", Karachi: "ready", Hyderabad: "ready", Federal: "tight", Peshawar: "late", Punjab: "late" });
  });
});
