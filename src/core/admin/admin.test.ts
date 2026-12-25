import { describe, expect, it } from "vitest";
import { adminOf, isAdminEmail } from "./access";
import { parseBoard } from "./board";
import { changedFields, FIELDS, keyFor, overlay, parseForm, stamped, toForm, warningsFor, type Values } from "./record";

const list = "One@example.com, two@example.com";
const claims = { sub: "1", email: "one@example.com", app_metadata: { role: "admin" }, amr: [{ method: "otp" }] };

describe("who is an admin", () => {
  it("needs the role, a listed address and an emailed link", () => {
    expect(adminOf(claims, list)).toBe("one@example.com");
    expect(adminOf({ ...claims, amr: [{ method: "email/signup" }] }, list)).toBe("one@example.com");
    for (const no of [
      null,
      { ...claims, app_metadata: {} },
      { ...claims, app_metadata: { role: "student" } },
      { ...claims, email: "three@example.com" },
      { ...claims, email: undefined },
      { ...claims, is_anonymous: true },
      { ...claims, amr: [{ method: "password" }] },
      { ...claims, amr: [{ method: "oauth", provider: "google" }] },
      { ...claims, amr: [{ method: "otp" }, { method: "oauth" }] },
      { ...claims, amr: undefined },
    ]) expect(adminOf(no, list)).toBeNull();
    expect(adminOf(claims, undefined)).toBeNull();
    expect(adminOf(claims, "")).toBeNull();
  });
  it("matches whole addresses only", () => {
    expect(isAdminEmail(" TWO@example.com ", list)).toBe(true);
    expect(isAdminEmail("wo@example.com", list)).toBe(false);
    expect(isAdminEmail("", "a@b.c,,")).toBe(false);
  });
});

const today = "2027-01-05";
const live: Values = {
  name: "Horizon Award", provider: "Example University", country: "Türkiye", level: "bachelors", deadline: "2027-02-20", deadline_varies: false,
  result_rule: "provisional_ok", coverage: { tuition: "yes", stipend: "not_stated", housing: "no", flights: "not_stated", insurance: "yes", app_fee: "not_stated" },
  min_pct: 70, age_max: 21, groups_allowed: "Any", fields_of_study: null, tests_needed: null, free_to_apply: null,
  official_url: "https://example.edu/award", apply_url: null, deadline_source_url: null, college_unitid: null, notes: null,
};

describe("the record form", () => {
  it("goes to the form and back unchanged", () => {
    expect(parseForm("scholarship", toForm("scholarship", live))).toEqual({ ok: true, values: live });
    const contest = { name: "Physics Cup", run_by: "Example Society", tier: "A", country: "UK", mode: "online", subject: "Physics", deadline: "2027-03-01", open_date: null, contest_dates: null, entry_fee: null, leads_to: null, official_url: "https://example.org", date_source_url: null, notes: null, eligibility: { classes: "Class 9 to 12", max_age: 19 } };
    expect(parseForm("competition", toForm("competition", contest))).toEqual({ ok: true, values: contest });
    const upload = { ...live, result_rule: "upload_by:2027-08-31" };
    expect(parseForm("scholarship", toForm("scholarship", upload))).toEqual({ ok: true, values: upload });
  });
  it("names each field that can't be saved", () => {
    const form = toForm("scholarship", live);
    const errors = (change: Record<string, string>) => {
      const r = parseForm("scholarship", { ...form, ...change });
      return r.ok ? {} : r.errors;
    };
    expect(errors({ name: " ", deadline: "2027-02-30", official_url: "javascript:alert(1)", min_pct: "120", age_max: "21.5", level: "phd" })).toEqual({
      name: "required", deadline: "date", official_url: "url", min_pct: "number", age_max: "number", level: "choice",
    });
    expect(errors({ deadline: "" })).toEqual({ deadline: "deadline_or_varies" });
    expect(errors({ deadline_varies: "yes" })).toEqual({ deadline: "both_deadlines" });
    expect(errors({ result_rule: "upload_by" })).toEqual({ upload_by: "required" });
    expect(errors({ deadline: "", deadline_varies: "yes" })).toEqual({});
  });
  it("stamps every save, and clears the recheck flag only for a deadline still to come", () => {
    expect(stamped("scholarship", live, "one@example.com", null, today)).toMatchObject({ verified: true, last_checked: today, checked_by: "one@example.com", needs_recheck: false, match_key: "example university|horizon|bachelors" });
    expect(stamped("scholarship", { ...live, deadline: "2027-01-04" }, "a", null, today).needs_recheck).toBe(true);
    expect(stamped("scholarship", { ...live, deadline: null, deadline_varies: true }, "a", null, today).needs_recheck).toBe(false);
    expect(keyFor("competition", { name: "New name", run_by: "x" }, "devpost:12")).toBe("devpost:12");
    expect(keyFor("competition", { name: "New name", run_by: "x" }, "hackclub:a1")).toBe("hackclub:a1");
  });
});

describe("a pipeline item over its live record", () => {
  it("keeps what the page doesn't say, and marks only what differs", () => {
    const next = overlay("scholarship", live, { name: "Horizon Award", deadline: "2027-02-10", min_pct: null, coverage: { stipend: "yes", tuition: "not_stated" }, notes: "" }, today);
    expect(changedFields("scholarship", live, next)).toEqual(["deadline", "coverage.stipend"]);
    expect(next.min_pct).toBe(70);
  });
  it("never puts last year's date over a later one", () => {
    expect(overlay("scholarship", live, { deadline: "2026-02-20" }, today).deadline).toBe("2027-02-20");
    expect(overlay("scholarship", { ...live, deadline: "2026-02-20" }, { deadline: "2027-02-18" }, today).deadline).toBe("2027-02-18");
    const varies = overlay("scholarship", { ...live, deadline: null, deadline_varies: true }, { deadline: "2027-02-18" }, today);
    expect(varies).toMatchObject({ deadline: "2027-02-18", deadline_varies: false });
  });
  it("warns about past dates, other domains and empty fields", () => {
    const known = new Set(["example.edu"]);
    expect(warningsFor("scholarship", live, "https://example.edu/award", known, today)).toEqual([]);
    expect(warningsFor("scholarship", { name: "X", deadline: "2026-12-01", official_url: "https://blog.example.net" }, "https://blog.example.net/x", known, today)).toEqual([
      "date_past", "no_rule", "not_official", "not_official_source", "empty_required",
    ]);
    expect(warningsFor("scholarship", { ...live, deadline: null }, null, known, today)).toEqual(["no_deadline"]);
  });
  it("has every form field named once", () => {
    for (const fields of Object.values(FIELDS)) expect(new Set(fields.map((f) => f.name)).size).toBe(fields.length);
  });
});

describe("board dates", () => {
  const row = { exam: "hssc_part2", year: "2027", student_group: "all", status: "date_announced", result_date: "2027-09-08", result_source_url: "https://example.edu.pk/r", exam_end: "2027-06-20" };
  it("needs an official date and its source before the clock may call it official", () => {
    expect(parseBoard(row)).toMatchObject({ ok: true, values: { year: 2027, result_date: "2027-09-08", notes: null } });
    expect(parseBoard({ ...row, result_date: "", result_source_url: "" })).toEqual({ ok: false, errors: { result_date: "required", result_source_url: "required" } });
    expect(parseBoard({ ...row, status: "not_announced", result_date: "", result_source_url: "" }).ok).toBe(true);
    expect(parseBoard({ ...row, exam_end: "2027-10-01" })).toEqual({ ok: false, errors: { result_date: "result_before_exam" } });
  });
});
