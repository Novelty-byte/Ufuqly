import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { laneContext, placeRecord, whatIfLate, type LaneContext, type LaneRecord } from "./lanes";
import { resultClock } from "./result-clock";

const ctx: LaneContext = {
  today: "2026-12-22",
  resultDate: "2027-07-31",
  inHand: false,
  firstYear: false,
  part1ResultDate: null,
  isPakistani: true,
  papersReadyTo: "2027-09-11",
};
const rec = (result_rule: string, deadline: string | null, extra: Partial<LaneRecord> = {}): LaneRecord => ({
  id: "r1",
  result_rule,
  deadline,
  deadline_varies: false,
  ...extra,
});
const place = (r: LaneRecord, c: Partial<LaneContext> = {}) => placeRecord(r, { ...ctx, ...c });

describe("lane rules table", () => {
  it("part1_ok with a future deadline: Apply now", () => {
    expect(place(rec("part1_ok", "2027-03-01")).placement).toBe("apply_now");
  });

  it("part1_ok for Class 11: Next cycle when the deadline falls before her Part I result", () => {
    const c11 = { firstYear: true, part1ResultDate: "2027-10-05", resultDate: "2028-07-31" };
    expect(place(rec("part1_ok", "2027-03-01"), c11).placement).toBe("next_cycle");
    expect(place(rec("part1_ok", "2027-11-15"), c11).placement).toBe("apply_now");
  });

  it("provisional_ok with a future deadline: Apply now, send result later", () => {
    expect(place(rec("provisional_ok", "2027-02-20")).placement).toBe("apply_now_send_later");
  });

  it("an application before the result needs the attested papers by 30 September of the year it starts, 3 weeks after the result at best", () => {
    const on = (resultDate: string, deadline = "2027-01-20", c: Partial<LaneContext> = {}) => place(rec("provisional_ok", deadline), { resultDate, papersReadyTo: addDays(resultDate, 42), ...c });
    expect(on("2027-08-17")).toMatchObject({ placement: "apply_now_send_later", papersBy: "2027-09-30", ibccTight: false }); // Karachi
    expect(on("2027-09-09")).toMatchObject({ placement: "apply_now_send_later", ibccTight: true }); // Federal: just in time
    expect(on("2027-09-10").placement).toBe("next_cycle");
    expect(on("2027-09-23").placement).toBe("next_cycle"); // Punjab
    expect(on("2027-09-23", "2027-10-15")).toMatchObject({ placement: "apply_now_send_later", papersBy: "2028-09-30" }); // for the year after
    expect(on("2027-09-23", "2026-12-31").placement).toBe("next_cycle"); // a deadline in autumn is for the next autumn
    expect(on("2028-08-17", "2027-01-20", { firstYear: true }).placement).toBe("next_cycle"); // Class 11: this year's round is too early
    expect(place(rec("part1_ok", "2027-01-20"), { resultDate: "2027-09-23", papersReadyTo: "2027-11-04" }).placement).toBe("next_cycle");
  });

  it("without IBCC papers (another nationality, or a degree) the result itself counts, and without a date nothing is ruled out", () => {
    const on = (resultDate: string | null) => place(rec("provisional_ok", "2027-01-20"), { resultDate, papersReadyTo: null }).placement;
    expect(on("2027-09-30")).toBe("apply_now_send_later");
    expect(on("2027-10-31")).toBe("next_cycle");
    expect(on(null)).toBe("apply_now_send_later");
  });

  it("a scholarship that lets students arrive later has its own date, which counts instead of September", () => {
    const punjab = { resultDate: "2027-09-23", papersReadyTo: "2027-11-04" };
    expect(place(rec("upload_by:2027-10-31", "2027-01-20"), punjab)).toMatchObject({ placement: "apply_now_upload_by", papersBy: "2027-10-31", ibccTight: true });
  });

  it("upload_by: Apply now, upload by date, when result + 14 days is on or before the upload date", () => {
    expect(place(rec("upload_by:2027-08-14", "2027-02-20")).placement).toBe("apply_now_upload_by"); // exactly 14 days
    expect(place(rec("upload_by:2027-08-13", "2027-02-20")).placement).toBe("next_cycle"); // 13 days
  });

  it("final_required: Apply after result when the result comes before the deadline", () => {
    expect(place(rec("final_required", "2027-08-15")).placement).toBe("apply_after_result");
    expect(place(rec("final_required", "2027-07-31")).placement).toBe("next_cycle"); // same day is not before
  });

  it("any rule with a passed deadline: Next cycle", () => {
    for (const rule of ["part1_ok", "provisional_ok", "upload_by:2027-12-31", "final_required"]) {
      expect(place(rec(rule, "2026-12-21")).placement).toBe("next_cycle");
    }
  });

  it("a deadline today is still open", () => {
    expect(place(rec("provisional_ok", "2026-12-22")).placement).toBe("apply_now_send_later");
  });
});

describe("IBCC warning", () => {
  it("flags a record when the papers may not be ready by its deadline, and keeps its lane", () => {
    const r = place(rec("final_required", "2027-09-01"));
    expect(r).toMatchObject({ placement: "apply_after_result", ibccTight: true });
  });

  it("compares with the upload date for upload_by records", () => {
    expect(place(rec("upload_by:2027-09-01", "2027-02-01")).ibccTight).toBe(true);
    expect(place(rec("upload_by:2027-09-15", "2027-02-01")).ibccTight).toBe(false);
  });

  it("is never shown to students who aren't Pakistani, or on Next cycle cards", () => {
    expect(place(rec("final_required", "2027-09-01"), { isPakistani: false, papersReadyTo: null }).ibccTight).toBe(false);
    expect(place(rec("final_required", "2027-07-01")).ibccTight).toBe(false);
  });
});

describe("Result in hand", () => {
  const inHand = { inHand: true, resultDate: null, papersReadyTo: null };

  it("final_required and upload_by with a future deadline go to Apply now", () => {
    expect(place(rec("final_required", "2027-03-01"), inHand).placement).toBe("apply_now");
    expect(place(rec("upload_by:2027-08-31", "2027-03-01"), inHand).placement).toBe("apply_now");
  });

  it("a passed deadline is still Next cycle", () => {
    expect(place(rec("final_required", "2026-11-30"), inHand).placement).toBe("next_cycle");
  });
});

describe("Deadline set by each university", () => {
  it("never lands in a lane", () => {
    for (const rule of ["part1_ok", "provisional_ok", "upload_by:2027-08-31", "final_required"]) {
      expect(place(rec(rule, null, { deadline_varies: true })).placement).toBe("deadline_varies");
    }
  });
});

describe("what-if: result 2 weeks late", () => {
  it("moves a record whose deadline falls inside those 2 weeks, and only that one", () => {
    const records = [rec("final_required", "2027-08-10", { id: "tight" }), rec("final_required", "2027-09-30", { id: "safe" })];
    const { changes, placements } = whatIfLate(records, ctx);
    expect(changes).toEqual([{ id: "tight", from: "apply_after_result", to: "next_cycle" }]);
    expect(placements.find((p) => p.id === "safe")?.placement).toBe("apply_after_result");
  });

  it("moves an application sent now when 2 more weeks would bring the papers after September", () => {
    const { changes } = whatIfLate([rec("provisional_ok", "2027-01-20")], { ...ctx, resultDate: "2027-09-09", papersReadyTo: "2027-10-21" });
    expect(changes).toEqual([{ id: "r1", from: "apply_now_send_later", to: "next_cycle" }]);
  });

  it("changes nothing for a student whose result is in hand", () => {
    expect(whatIfLate([rec("final_required", "2027-03-01")], { ...ctx, inHand: true, resultDate: null }).changes).toEqual([]);
  });
});

describe("laneContext", () => {
  it("takes the result date, Part I milestone and paperwork from the Result Clock", () => {
    const history = [
      { board: "Test Board", exam: "hssc_part2" as const, year: 2026, student_group: "all" as const, status: "result_out" as const, exam_end: null, result_date: "2026-07-31" },
      { board: "Test Board", exam: "hssc_part1" as const, year: 2026, student_group: "all" as const, status: "result_out" as const, exam_end: null, result_date: "2026-10-05" },
    ];
    const clock = resultClock({ board: "Test Board", stage: "class_11", group: null, isPakistani: true, expectedResultMonth: null, history, today: "2026-12-22" });
    expect(laneContext(clock, { stage: "class_11", isPakistani: true }, "2026-12-22")).toEqual({
      today: "2026-12-22",
      resultDate: "2028-07-31",
      inHand: false,
      firstYear: true,
      part1ResultDate: "2027-10-05",
      isPakistani: true,
      papersReadyTo: "2028-09-11",
    });
  });
});
