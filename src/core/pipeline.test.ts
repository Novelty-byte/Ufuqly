import { describe, expect, it } from "vitest";
import type { Values } from "./admin/record";
import { changesTo, checked, decide, everyRow, extractPrompt, fromDevpost, fromHackClub, listedElsewhere, lastDay, similar, stableText, type Extracted, type LiveRow, type QueueRow } from "./pipeline";

const today = "2026-12-23";
const url = "https://www.example.edu/award/";
const cover = { tuition: "yes", stipend: "not_stated", housing: "not_stated", flights: "not_stated", insurance: "not_stated", app_fee: "not_stated" } as const;
const raw: Extracted = {
  name: "Horizon  Award 2027", provider: "Example University", country: "Türkiye", level: "bachelors", deadline: "2027-02-20", deadline_varies: false, result_rule: "upload_by", upload_by: "2027-08-31",
  coverage: cover, min_pct: 70, age_max: 21, groups_allowed: "Any", fields_of_study: null, tests_needed: null, free_to_apply: null, apply_url: "https://apply.example.edu",
};
const page = { url, text: "Apply by 20 February 2027 at https://apply.example.edu and upload the result by 31 August 2027." };
const found = checked("scholarship", [raw], page)[0];
const live = { ...found, official_url: url, id: "live-1", match_key: "example university|horizon|bachelors", name: "Horizon Award", notes: "By hand", groups_allowed: "Any (12 years)" } as LiveRow;
const row = (status: QueueRow["status"], hash = "h1", key = live.match_key): QueueRow => ({ id: "q1", kind: "scholarship", match_key: key, content_hash: hash, status });

describe("a page's hash text", () => {
  it("ignores images, link parameters and spacing, not words", () => {
    const a = "Deadline  20 Feb\n![logo](https://x/a.png?v=1) [Apply](https://x/apply?session=1)";
    expect(stableText(a)).toBe(stableText("Deadline 20 Feb ![logo](https://x/b.png) [Apply](https://x/apply?session=2)"));
    expect(stableText(a)).not.toBe(stableText(a.replace("20", "21")));
  });
});

describe("what code keeps of Gemini's reading", () => {
  it("keeps what the page backs", () => {
    expect(found).toMatchObject({ name: "Horizon Award 2027", deadline: "2027-02-20", result_rule: "upload_by:2027-08-31", official_url: url, apply_url: "https://apply.example.edu", deadline_source_url: url });
  });
  it("drops dates with no year on the page, dates that don't exist, links that aren't there and odd numbers", () => {
    const [r] = checked("scholarship", [{ ...raw, deadline: "2028-02-20", upload_by: "2027-02-30", apply_url: "https://other.example.net", min_pct: 700, age_max: 0 }], page);
    expect(r).toMatchObject({ deadline: null, deadline_source_url: null, result_rule: null, apply_url: null, min_pct: null, age_max: null });
    expect(checked("scholarship", [{ ...raw, name: " " }], page)).toEqual([]);
  });
});

describe("duplicate rules", () => {
  const run = (f: Values, queue: QueueRow[] = [], hash = "h1", rows: LiveRow[] = [live]) => decide("scholarship", f, hash, rows, queue, today);
  it("drops a record that says the same, even in other words", () => {
    expect(run({ ...found, groups_allowed: "All groups" })).toEqual({ do: "nothing", why: "same" });
  });
  it("queues a change to the live record, with only what changed", () => {
    expect(run({ ...found, deadline: "2027-02-25" })).toMatchObject({ do: "add", change_type: "changed", live_record_id: "live-1", values: { name: "Horizon Award", deadline: "2027-02-25", deadline_source_url: url } });
    expect(run({ ...found, deadline: "2027-02-25" })).not.toHaveProperty("values.groups_allowed");
    expect(changesTo("scholarship", live, { ...found, deadline: "2026-02-20" }, today)).toBeNull(); // last year's date
    expect(changesTo("scholarship", live, { ...found, tests_needed: "IELTS" }, today)).toMatchObject({ tests_needed: "IELTS" }); // fills a blank
  });
  it("queues a new record, or a possible duplicate for the admin to decide", () => {
    const other = { ...found, name: "Merit Grant", official_url: "https://www.example.edu/merit" };
    expect(run(other)).toMatchObject({ change_type: "new", live_record_id: null });
    expect(run({ ...other, official_url: "http://example.edu/award?lang=en" })).toMatchObject({ change_type: "possible_duplicate", live_record_id: "live-1" });
    expect(run({ ...other, name: "The Horizon Award for Undergraduates" })).toMatchObject({ change_type: "possible_duplicate" });
    expect(run({ ...other, name: "The Horizon Award", provider: "Someone Else" })).toMatchObject({ change_type: "new" });
  });
  it("updates a pending item, and leaves a reviewed one alone until the page changes", () => {
    const change = { ...found, deadline: "2027-02-25" };
    expect(run(change, [row("pending", "old")])).toMatchObject({ do: "update", id: "q1" });
    for (const status of ["rejected", "skipped", "approved"] as const) expect(run(change, [row(status)])).toEqual({ do: "nothing", why: "reviewed" });
    expect(run(change, [row("rejected")], "h2")).toMatchObject({ do: "add" });
  });
  it("keeps what an admin completed in a pending item, and still takes the page's new date", () => {
    const done = { ...found, groups_allowed: "Pre-Medical", coverage: { ...cover, housing: "yes" }, notes: "Checked by hand" };
    const read = { ...found, deadline: "2027-03-01", groups_allowed: null, result_rule: "part1_ok", tests_needed: "IELTS" };
    const again = (values: Values) => run(read, [{ ...row("pending", "old"), values }], "h2", []);
    expect(again(done)).toMatchObject({
      do: "update", values: { deadline: "2027-03-01", groups_allowed: "Pre-Medical", result_rule: "upload_by:2027-08-31", tests_needed: "IELTS", coverage: { tuition: "yes", housing: "yes" }, notes: "Checked by hand" },
    });
    expect(again(found)).toMatchObject({ do: "update", values: read }); // no notes: nobody touched it
  });
  it("compares names without years and filler words", () => {
    expect(similar("Türkiye Bursları Scholarship 2027", "Turkiye Burslari")).toBe(true);
    expect(similar("Gates Cambridge", "Oxford Cambridge Trust")).toBe(false);
  });
});

it("tells Gemini only about records from the page's own site", () => {
  const elsewhere = { ...live, name: "Far Award", official_url: "https://far.example.org" } as LiveRow;
  const prompt = extractPrompt("scholarship", page, [live, elsewhere], today);
  expect(prompt).toContain("Horizon Award");
  expect(prompt).not.toContain("Far Award");
});

describe("Hack Club's hackathons", () => {
  const h = { id: "a1", name: "Teen Hacks", website: "https://teen.example/", start: "2027-01-08T12:00:00.000Z", end: "2027-01-10T12:00:00.000Z", city: null, country: null, virtual: true, hybrid: false };
  it("keeps online ones and those in Pakistan that aren't over", () => {
    const lahore = { ...h, id: "pk", virtual: false, city: "Lahore", country: "Pakistan", start: "2027-02-27T08:00:00.000Z", end: "2027-02-28T20:00:00.000Z" };
    const items = fromHackClub([lahore, h, { ...h, id: "us", virtual: false, country: "United States" }, { ...h, id: "old", end: "2026-12-01T00:00:00.000Z" }, { id: "broken" }], today);
    expect(items.map((i) => i.key)).toEqual(["hackclub:a1", "hackclub:pk"]);
    expect(items[0].values).toMatchObject({ mode: "online", deadline: "2027-01-10", official_url: "https://teen.example/", eligibility: { classes: "High school students" } });
    expect(items[1].values).toMatchObject({ mode: "in_person", deadline: "2027-02-27", country: "Pakistan", contest_dates: "2027-02-27 to 2027-02-28, Lahore" });
  });
  it("leaves out one in Pakistan that has started: nobody can enter it any more", () => {
    const running = { ...h, virtual: false, country: "Pakistan", start: "2026-12-20T08:00:00.000Z", end: "2027-02-28T20:00:00.000Z" };
    expect(fromHackClub([running], today)).toEqual([]);
    expect(fromHackClub([{ ...running, virtual: true }], today)).toHaveLength(1);
  });
  it("knows the same hackathon from the other list, but not from its own", () => {
    const [item] = fromHackClub([h], today);
    expect(listedElsewhere(item, [{ match_key: "devpost:9", name: "Teen Hacks 2027" }])).toBe(true);
    expect(listedElsewhere(item, [{ match_key: item.key, name: "Teen Hacks" }, { match_key: "devpost:8", name: "Other Jam" }])).toBe(false);
  });
});

describe("Devpost hackathons", () => {
  it("reads Devpost's date ranges", () => {
    expect(lastDay("Nov 11, 2026 - Jan 11, 2027")).toBe("2027-01-11");
    expect(lastDay("Dec 01 - 31, 2026")).toBe("2026-12-31");
    expect(lastDay("Jan 05 - Feb 07, 2027")).toBe("2027-02-07");
    expect(lastDay("Jan 05, 2027")).toBe("2027-01-05");
    expect(lastDay("soon")).toBeNull();
  });
  it("keeps open ones a student in Pakistan can enter, the busiest first", () => {
    const h = { id: 1, title: "A", url: "https://a.devpost.com/", open_state: "open", invite_only: false, submission_period_dates: "Dec 01 - 31, 2026", displayed_location: { location: "Online" }, organization_name: "Org", registrations_count: 10, themes: [{ name: "Web" }] };
    const items = fromDevpost([h, { ...h, id: 2, registrations_count: 99 }, { ...h, id: 3, invite_only: true }, { ...h, id: 4, displayed_location: { location: "Berlin" } }, { ...h, id: 5, submission_period_dates: "Dec 01 - 20, 2026" }, { id: 6 }], today);
    expect(items.map((i) => i.key)).toEqual(["devpost:2", "devpost:1"]);
    expect(items[0].values).toMatchObject({ deadline: "2026-12-31", mode: "online", official_url: "https://a.devpost.com/" });
    const [mine] = [{ ...items[0].values, id: "c1", match_key: "devpost:2" } as LiveRow];
    expect(decide("competition", items[0].values, "h", [mine], [], today, "devpost:2")).toEqual({ do: "nothing", why: "same" });
  });
});

describe("reading a whole table", () => {
  it("asks again after the last row until nothing is left, however many the database gives at a time", async () => {
    const table = Array.from({ length: 2500 }, (_, i) => ({ id: `a${String(i).padStart(5, "0")}` }));
    for (const most of [1000, 400]) {
      const rows = await everyRow(async (after) => table.filter((r) => r.id > after).slice(0, most));
      expect(rows.map((r) => r.id)).toEqual(table.map((r) => r.id));
    }
    expect(await everyRow(async () => [])).toEqual([]);
  });
});
