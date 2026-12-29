import { messages } from "@/messages/en";
import { describe, expect, it } from "vitest";
import type { CalendarChoices } from "./ics";
import type { LaneContext } from "./lanes";
import type { PlanCompetition, PlanRecord, SavedEstimate } from "./plan";
import { confirmEmail, dueDeadlines, planDeadlines, reminderChanges, reminderEmail, type Deadline, type SavedReminder } from "./reminders";

const TODAY = "2026-12-22";
const lanes: Omit<LaneContext, "today"> = { resultDate: "2027-08-05", inHand: false, firstYear: false, part1ResultDate: null, isPakistani: true, papersReadyTo: null };
const profile = { stage: "class_12" as const, birth_year: 2008, student_group: null, fields: [] };

// Test fixtures only: made-up records.
const rec = (id: string, extra: Partial<PlanRecord> = {}): PlanRecord => ({
  id,
  name: `Fixture ${id}`,
  provider: "Fixture Foundation",
  country: "UK",
  level: "bachelors",
  coverage: {},
  deadline: "2027-03-01",
  deadline_varies: false,
  result_rule: "provisional_ok",
  min_pct: null,
  age_max: null,
  groups_allowed: "Any",
  fields_of_study: "Any",
  tests_needed: "none",
  official_url: `https://${id}.example.org/`,
  free_to_apply: true,
  last_checked: "2026-12-01",
  college_unitid: null,
  ...extra,
});
const contest: PlanCompetition = { id: "c1", name: "Contest", tier: "A", subject: null, classes: "Class 9-12", max_age: null, deadline: "2027-01-20", official_url: "https://contest.example.org/" };
const plan = (records: PlanRecord[], choices: CalendarChoices = {}) => ({
  items: records.map((r) => ({ id: r.id, score: 1, parts: { country: { fit: "preferred" } } as never })),
  estimate: { clock: {} as SavedEstimate["clock"], lanes },
  records,
  choices,
});
const deadlinesOf = (records: PlanRecord[], competitions: PlanCompetition[] = [], today = TODAY) => planDeadlines(plan(records), competitions, profile, today, messages);
const daysFor = (deadlines: Deadline[], today = TODAY) => reminderChanges([], deadlines, today).add.map((r) => `${r.item_id} ${r.send_on}`);

describe("which deadlines get reminders", () => {
  it("30, 7 and 1 days before each one the student can make, competitions and upload dates too", () => {
    const deadlines = deadlinesOf([rec("open"), rec("upload", { result_rule: "upload_by:2027-08-31", deadline: "2027-02-10" })], [contest]);
    expect(deadlines.map((d) => `${d.date} ${d.title}`)).toEqual([
      "2027-01-20 Contest (competition)",
      "2027-02-10 Fixture upload",
      "2027-03-01 Fixture open",
      "2027-08-31 Fixture upload (upload your result)",
    ]);
    expect(daysFor(deadlinesOf([rec("open")]))).toEqual(["open 2027-01-30", "open 2027-02-22", "open 2027-02-28"]);
  });

  it("only what the student chose for their calendar, with what they added", () => {
    const biology = { ...profile, fields: ["medicine" as const] };
    const contests = Array.from({ length: 8 }, (_, i): PlanCompetition => ({ ...contest, id: `c${i}`, name: `Contest ${i}`, subject: "Biology" }));
    const ids = (choices: CalendarChoices) => planDeadlines(plan([rec("a"), rec("b")], choices), contests, biology, TODAY, messages).map((d) => d.id);
    expect(ids({})).toEqual(["c0", "c1", "c2", "c3", "c4", "c5", "a", "b"]); // the plan's own six
    expect(ids({ a: false, c0: false, c7: true, result: false })).toEqual(["c1", "c2", "c3", "c4", "c5", "c7", "b"]);

    // taken out: its unsent rows go; put back: they return
    const saved: SavedReminder[] = [{ id: 1, item_kind: "scholarship", item_id: "a", send_on: "2027-01-30", sent: false }, { id: 2, item_kind: "scholarship", item_id: "a", send_on: "2027-02-22", sent: true }];
    const without = reminderChanges(saved, planDeadlines(plan([rec("a")], { a: false }), [], profile, TODAY, messages), TODAY);
    expect(without).toEqual({ add: [], remove: [1] });
    expect(reminderChanges([], planDeadlines(plan([rec("a")], { a: true }), [], profile, TODAY, messages), TODAY).add).toHaveLength(3);
  });

  it("never a deadline_varies record, a passed deadline or one the student can't make", () => {
    const never = [
      rec("varies", { deadline: null, deadline_varies: true }),
      rec("passed", { deadline: "2026-12-21" }),
      rec("needs-result", { result_rule: "final_required", deadline: "2027-03-01" }),
    ];
    expect(deadlinesOf(never)).toEqual([]);
    expect(daysFor(deadlinesOf(never))).toEqual([]);
  });

  it("only the days still ahead: a deadline in 20 days gets 7 and 1", () => {
    expect(daysFor(deadlinesOf([rec("soon", { deadline: "2027-01-11" })]))).toEqual(["soon 2027-01-04", "soon 2027-01-10"]);
  });
});

describe("keeping the saved rows in step with the plan", () => {
  const row = (id: number, item_id: string, send_on: string, sent = false): SavedReminder => ({ id, item_kind: "scholarship", item_id, send_on, sent });

  it("changes nothing when nothing changed", () => {
    const saved = [row(1, "a", "2027-01-30"), row(2, "a", "2027-02-22"), row(3, "a", "2027-02-28")];
    expect(reminderChanges(saved, deadlinesOf([rec("a")]), TODAY)).toEqual({ add: [], remove: [] });
  });

  it("a rebuilt plan drops the records that left and adds the new ones", () => {
    const saved = [row(1, "gone", "2027-01-30"), row(2, "gone", "2026-12-01", true)];
    const { add, remove } = reminderChanges(saved, deadlinesOf([rec("new")]), TODAY);
    expect(remove).toEqual([1]); // the sent one stays as a record of what was sent
    expect(add.map((r) => r.item_id)).toEqual(["new", "new", "new"]);
  });

  it("a moved deadline moves its reminders", () => {
    const saved = [row(1, "a", "2027-01-30"), row(2, "a", "2027-02-22"), row(3, "a", "2027-02-28")];
    const { add, remove } = reminderChanges(saved, deadlinesOf([rec("a", { deadline: "2027-04-01" })]), TODAY);
    expect(remove).toEqual([1, 2, 3]);
    expect(add.map((r) => r.send_on)).toEqual(["2027-03-02", "2027-03-25", "2027-03-31"]);
  });

  it("a day the cron missed is kept while the deadline is ahead, and dropped once it has passed", () => {
    const saved = [row(1, "a", "2027-02-22")];
    const at = (today: string) => reminderChanges(saved, deadlinesOf([rec("a")], [], today), today).remove;
    expect(at("2027-02-24")).toEqual([]);
    expect(at("2027-03-02")).toEqual([1]);
  });
});

describe("the email", () => {
  const links = { plan: "https://ufuqly.example/plan/1", stop: "https://ufuqly.example/settings?stop=x.y&z" };
  const due = (records: PlanRecord[], today: string, sendOn: string[]) =>
    dueDeadlines(deadlinesOf(records, [], today), records.flatMap((r) => sendOn.map((send_on) => ({ item_kind: "scholarship" as const, item_id: r.id, send_on }))));

  it("names the deadline, its date, the days left and the official page", () => {
    const { subject, html } = reminderEmail(due([rec("a")], "2027-02-22", ["2027-02-22"]), "2027-02-22", links, messages);
    expect(subject).toBe("7 days left: Fixture a");
    for (const part of ["Fixture a", "1 March 2027. 7 days left.", "https://a.example.org/", links.plan, "Stop these emails", "stop=x.y&#38;z"]) expect(html).toContain(part);
  });

  it("puts everything due on one day in one email, soonest first", () => {
    const records = [rec("b", { deadline: "2027-03-01" }), rec("a", { deadline: "2027-02-23" })];
    const { subject } = reminderEmail(due(records, "2027-02-22", ["2027-02-22"]), "2027-02-22", links, messages);
    expect(subject).toBe("2 deadlines in your plan, the first with 1 day left");
  });

  it("a late reminder says the days really left, once for a deadline with two rows", () => {
    const late = due([rec("a")], "2027-03-01", ["2027-02-22", "2027-02-28"]);
    expect(late).toHaveLength(1);
    expect(reminderEmail(late, "2027-03-01", links, messages).subject).toBe("Closes today: Fixture a");
  });

  it("escapes names, so a record can't add markup", () => {
    const { html } = reminderEmail(due([rec("a", { name: '<img src=x onerror="1">' })], "2027-02-22", ["2027-02-22"]), "2027-02-22", links, messages);
    expect(html).not.toContain("<img");
  });
});

describe("the email that checks an address", () => {
  it("has the link, and tells a stranger to do nothing", () => {
    const { subject, html } = confirmEmail("https://ufuqly.example/settings?confirm=a&b", messages);
    expect(subject).toBe(messages.email.confirm.subject);
    expect(html).toContain('href="https://ufuqly.example/settings?confirm=a&#38;b"');
    expect(html).toContain(messages.email.confirm.notYou.replaceAll("'", "&#39;"));
  });
});
