import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import type { CompetitionRecord } from "./chat/records";
import { calendarEvents } from "./ics";
import type { PlanRecord, SavedEstimate } from "./plan";
import { byMonth, savedCalendar, savedPage, type SavedKind, type SavedRow } from "./saved";

const TODAY = "2026-12-26";

// Test fixtures only: made-up records, not real scholarships or competitions.
const scholarship = (id: string, extra: Partial<PlanRecord> = {}): PlanRecord => ({
  id,
  name: `Fixture ${id}`,
  provider: "Fixture University",
  country: "UK",
  level: "bachelors",
  coverage: {},
  deadline: "2027-03-01",
  deadline_varies: false,
  result_rule: "provisional_ok",
  min_pct: null,
  age_max: null,
  groups_allowed: null,
  fields_of_study: null,
  tests_needed: null,
  official_url: "https://example.org/s",
  free_to_apply: null,
  last_checked: "2026-12-01",
  college_unitid: null,
  ...extra,
});
const contest = (id: string, extra: Partial<CompetitionRecord> = {}): CompetitionRecord => ({
  kind: "competition",
  id,
  name: `Contest ${id}`,
  tier: "B",
  subject: null,
  runBy: "Fixture Society",
  country: "Pakistan",
  mode: "online",
  classes: null,
  maxAge: null,
  openDate: null,
  deadline: "2027-02-01",
  contestDates: null,
  entryFee: null,
  leadsTo: null,
  officialUrl: "https://example.org/c",
  lastChecked: "2026-12-01",
  ...extra,
});
// Class 12, result expected on 23 September 2027
const estimate = {
  clock: { kind: "estimate", resultDate: "2027-09-23", target: { method: "gap" }, hecReminder: false },
  lanes: { resultDate: "2027-09-23", inHand: false, firstYear: false, part1ResultDate: null, isPakistani: true, papersReadyTo: "2027-11-04" },
} as unknown as SavedEstimate;

const row = (kind: SavedKind, id: string, removed = false): SavedRow => ({ kind, id, savedAt: "2026-12-26T08:00:00Z", removed });
function page(records: PlanRecord[], competitions: CompetitionRecord[], { rows, plan = null, today = TODAY }: { rows?: SavedRow[]; plan?: SavedEstimate | null; today?: string } = {}) {
  const all = [...records.map((r) => row("scholarship", r.id)), ...competitions.map((c) => row("competition", c.id))];
  return savedPage({ rows: rows ?? all, records, competitions, estimate: plan, today });
}
const dates = (p: ReturnType<typeof savedPage>) => p.timetable.map((d) => `${d.date} ${d.what}`);

describe("what the saved page shows", () => {
  it("never puts an item without a date in the timetable, and keeps it in its list", () => {
    const p = page(
      [scholarship("varies", { deadline: "2027-03-01", deadline_varies: true }), scholarship("none", { deadline: null })],
      [contest("words", { deadline: "2026-12-01", contestDates: "8-28 Feb 2027" })],
      { plan: null },
    );
    expect(p.timetable).toEqual([]);
    expect(p.scholarships.map((s) => [s.id, s.state])).toEqual([["varies", "varies"], ["none", "unannounced"]]);
    expect(p.scholarships[0]).toMatchObject({ deadline: null });
  });

  it("takes a contest's day only when it is exactly one day", () => {
    const words = ["8-28 Feb 2027", "February to April 2027", "2027-02", "2027-02-10 to 2027-02-12", " ", null];
    for (const contestDates of words) expect(dates(page([], [contest("c", { contestDates })]))).toEqual(["2027-02-01 register"]);
    const p = page([], [contest("c", { contestDates: "2027-02-20" })]);
    expect(dates(p)).toEqual(["2027-02-01 register", "2027-02-20 event"]);
    expect(page([], [contest("c", { contestDates: words[0] })]).competitions[0]).toMatchObject({ contestDates: "8-28 Feb 2027" });
  });

  it("shows when a competition opens only while that is ahead", () => {
    expect(dates(page([], [contest("c", { openDate: "2027-01-10" })]))).toEqual(["2027-01-10 opens", "2027-02-01 register"]);
    for (const openDate of [TODAY, "2026-11-01"]) expect(dates(page([], [contest("c", { openDate })]))).toEqual(["2027-02-01 register"]);
  });

  it("keeps closed items in the lists and takes all their dates out of the timetable", () => {
    const p = page([scholarship("s", { deadline: "2026-12-25", result_rule: "upload_by:2027-10-30" })], [contest("c", { deadline: "2026-12-25", contestDates: "2027-02-20" })], { plan: estimate });
    expect([p.scholarships[0].state, p.competitions[0].state]).toEqual(["closed", "closed"]);
    expect(dates(p)).toEqual(["2027-09-23 result"]);
  });

  it("still counts a deadline today", () => {
    expect(dates(page([scholarship("s", { deadline: TODAY })], [contest("c", { deadline: TODAY })]))).toEqual([`${TODAY} deadline`, `${TODAY} register`]);
  });

  it("says when a record was withdrawn, last in its list", () => {
    const rows = [row("scholarship", "gone"), row("scholarship", "s"), row("competition", "gone")];
    const p = page([scholarship("s", { deadline: "2026-01-01" })], [], { rows });
    expect(p.scholarships.map((s) => [s.id, s.state])).toEqual([["s", "closed"], ["gone", "withdrawn"]]);
    expect(p.competitions).toEqual([{ kind: "competition", id: "gone", state: "withdrawn" }]);
    expect(p.timetable).toEqual([]);
  });

  it("never shows a removed item, or one the student didn't save", () => {
    const p = page([scholarship("s"), scholarship("other")], [contest("c"), contest("other")], { rows: [row("scholarship", "s", true), row("competition", "c", true)] });
    expect(p).toEqual({ scholarships: [], competitions: [], timetable: [], degree: false });
  });

  it("works without a plan", () => {
    const p = page([scholarship("s", { result_rule: "upload_by:2027-10-30" })], [contest("c")]);
    expect(dates(p)).toEqual(["2027-02-01 register", "2027-03-01 deadline", "2027-10-30 upload_by"]);
    expect(p.scholarships[0].state).toBe("open");
  });

  it("shows the upload-by date when the result is in time for it, and no date of a round the student can't make", () => {
    expect(dates(page([scholarship("s", { result_rule: "upload_by:2027-10-30" })], [], { plan: estimate }))).toEqual(["2027-03-01 deadline", "2027-09-23 result", "2027-10-30 upload_by"]);
    for (const result_rule of ["upload_by:2027-10-01", "final_required"] as const) {
      const p = page([scholarship("s", { result_rule })], [], { plan: estimate });
      expect(p.scholarships[0]).toMatchObject({ state: "next_cycle", deadline: "2027-03-01" });
      expect(dates(p)).toEqual(["2027-09-23 result"]);
    }
  });

  it("marks the result as an estimate, unless the board announced it", () => {
    const result = (clock: object) => page([scholarship("s")], [], { plan: { ...estimate, clock: { ...estimate.clock, ...clock } } as SavedEstimate }).timetable.find((d) => d.what === "result");
    expect(result({})).toEqual({ what: "result", date: "2027-09-23", known: "estimate" });
    expect(result({ target: { method: "announced" } })).toMatchObject({ known: "announced" });
    expect(result({ kind: "student_estimate", target: null })).toMatchObject({ known: "student" });
    expect(result({ resultDate: "2026-12-01" })).toBeUndefined();
    expect(result({ resultDate: null })).toBeUndefined();
  });

  it("orders the dates across months and years, the next one first", () => {
    const p = page([scholarship("b", { deadline: "2028-01-05" }), scholarship("a", { deadline: "2027-01-31" })], [contest("c", { deadline: "2027-01-02", contestDates: "2027-12-31" })]);
    expect(p.timetable.map((d) => d.date)).toEqual(["2027-01-02", "2027-01-31", "2027-12-31", "2028-01-05"]);
    expect(byMonth(p.timetable).map(({ month, dates }) => [month, dates.length])).toEqual([["2027-01", 2], ["2027-12", 1], ["2028-01", 1]]);
  });

  it("lists what is still open first, by deadline", () => {
    const p = page([scholarship("closed", { deadline: "2026-01-01" }), scholarship("none", { deadline: null }), scholarship("late", { deadline: "2027-05-01" }), scholarship("soon", { deadline: "2027-01-05" })], []);
    expect(p.scholarships.map((s) => s.id)).toEqual(["soon", "late", "none", "closed"]);
  });

  it.each([0, 1, 40])("works with %i items", (n) => {
    const day = (i: number) => new Date(Date.UTC(2027, 0, 1 + ((i * 37) % 400))).toISOString().slice(0, 10);
    const half = Math.ceil(n / 2);
    const p = page(Array.from({ length: half }, (_, i) => scholarship(`s${i}`, { deadline: day(i) })), Array.from({ length: n - half }, (_, i) => contest(`c${i}`, { deadline: day(i + 50) })));
    expect([p.scholarships.length, p.competitions.length, p.timetable.length]).toEqual([half, n - half, n]);
    expect(p.timetable.map((d) => d.date)).toEqual(p.timetable.map((d) => d.date).sort());
    expect(byMonth(p.timetable).flatMap((m) => m.dates)).toEqual(p.timetable);
  });
});

describe("the calendar of the saved items", () => {
  const events = (p: ReturnType<typeof page>) => {
    const { result, left, ...items } = savedCalendar(p);
    return { left, events: calendarEvents({ today: TODAY, labels: messages.calendar, result: result && { date: result.date, note: "" }, ...items }) };
  };

  it("has every date of the timetable and no other, with the plan's own ids so nothing is added twice", () => {
    const early = { clock: { ...estimate.clock, resultDate: "2027-08-05" }, lanes: { ...estimate.lanes, resultDate: "2027-08-05", papersReadyTo: "2027-09-16" } };
    const p = page([scholarship("a"), scholarship("up", { result_rule: "upload_by:2027-10-30" })], [contest("c", { openDate: "2027-01-10", contestDates: "2027-02-20" })], { plan: early });
    const got = events(p);
    expect(got.events.map((e) => e.date)).toEqual(p.timetable.map((d) => d.date));
    expect(got.events.map((e) => e.uid)).toEqual(["opens-c", "competition-c", "contest-c", "scholarship-a", "scholarship-up", "result", "upload-up"]);
    expect(got.left).toEqual([]);
  });

  it("says what isn't added, and why", () => {
    const records = [scholarship("varies", { deadline_varies: true, deadline: null }), scholarship("none", { deadline: null }), scholarship("past", { deadline: "2026-11-01" }), scholarship("late", { result_rule: "final_required" })];
    const p = page(records, [contest("old", { deadline: "2026-12-01" })], { plan: estimate, rows: [...records.map((x) => row("scholarship", x.id)), row("scholarship", "gone"), row("competition", "old")] });
    const got = events(p);
    expect(got.events.map((e) => e.uid)).toEqual(["result"]);
    expect(Object.fromEntries(got.left.map((i) => [i.id, i.state]))).toEqual({ late: "next_cycle", varies: "varies", none: "unannounced", past: "closed", gone: "withdrawn", old: "closed" });
  });
});
