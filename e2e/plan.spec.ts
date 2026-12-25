// The plan page, a scholarship's page, the shared link and one test for each extra, at 390px. One student
// is signed in and saved once, without Gemini; the plan is built by the real route from the real records.
import { readFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { formatDate } from "../src/core/chat/format";
import { addDays, karachiToday } from "../src/core/dates";
import { resultClock, type ResultClockInput } from "../src/core/result-clock";
import type { BoardResultRow } from "../src/core/types";
import { savePlan } from "../src/lib/plan/data";
import { messages } from "../src/messages/en";
import { chatPage, chips, facts, launcher, makePlan, panel } from "./chat";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;

let session: Awaited<ReturnType<BrowserContext["storageState"]>>;
let planPath = "";
const studentId = () => planPath.split("/").at(-1) as string;
/** The student's own database client: their rows only (RLS). */
const own = () => createServerClient(url, key, { cookies: { getAll: () => session.cookies, setAll: () => {} } });
const lane = (page: Page, name: string) => page.locator(`[data-lane=${name}]`);
/** Opens the plan and waits until React has taken over the page, so a tap counts. */
async function openPlan(page: Page) {
  await page.goto(planPath);
  await page.waitForFunction(() => Object.keys(document.querySelector("[aria-pressed]") ?? {}).some((k) => k.startsWith("__reactProps")));
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  ({ path: planPath, state: session } = await makePlan(browser, facts));
});

test.afterAll(async () => {
  if (planPath) expect((await own().from("profiles").delete().eq("id", studentId())).error).toBeNull();
});

test.beforeEach(async ({ context }) => {
  await context.addCookies(session.cookies);
});

test("the plan: the Result Clock on top, three lanes, and deadlines the universities set in their own group", async ({ page }) => {
  await openPlan(page);
  await expect(page.getByRole("heading", { name: "Your board result is expected around" })).toBeVisible();
  await expect(page.getByText(/^(High|Medium|Low) confidence$/)).toBeVisible();
  for (const name of ["Apply now", "After your result", "Next cycle", "Deadline set by each university"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  // these cards show no date of their own and no days left
  const varies = lane(page, "varies").getByRole("article");
  expect(await varies.count()).toBeGreaterThan(0);
  expect(await varies.count()).toBeLessThanOrEqual(3);
  for (const text of await varies.allInnerTexts()) {
    expect(text).toContain("Each university sets its own deadline. Check the one you apply to.");
    expect(text.replace(/Your result is expected around .*/, "")).not.toMatch(/days? left|\d{4}/);
  }
  // the page fits the phone, and everything on it is big enough to tap
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await page.locator("main button:visible, main a:visible:not(h3 a)").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
});

test("How sure is this date: a closed line with the board's real past dates, for every kind of student", async ({ page }) => {
  test.setTimeout(120_000); // nine students, one page each
  const t = messages.plan.clock.past;
  const line = page.locator("details").filter({ hasText: t.label });
  const open = async () => {
    await openPlan(page);
    await expect(line).toBeVisible();
    await expect(line.getByRole("listitem").or(line.getByText(t.student)).first()).toBeHidden();
    expect((await line.locator("summary").boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await line.locator("summary").tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  };
  const { data } = await own().from("board_result_history").select("*");
  const rows = data as BoardResultRow[];
  const dates = (board: string, exam: string, group = "all") => rows.filter((r) => r.board === board && r.exam === exam && r.student_group === group && r.year < 2027 && r.result_date).map((r) => r.result_date as string).sort().reverse().map(formatDate);

  // the student's own board, exactly as stored; the what-if hides it and gives it back
  await open();
  const federal = dates("FBISE", "hssc_part2");
  expect(federal.length).toBeGreaterThanOrEqual(4);
  await expect(line.getByRole("listitem")).toHaveText(federal.map((d) => new RegExp(`^${d}`)));
  await expect(line).toContainText(t.moved(14, 2025));
  await expect(line).toContainText(t.guide);
  const whatIf = page.getByRole("switch", { name: /What if my result is late/ });
  await whatIf.tap();
  await expect(line).toBeHidden();
  await whatIf.tap();
  await expect(line.getByRole("listitem").first()).toBeVisible();

  // other students: the same page with another board, group or class in the profile
  const db = own();
  const { data: was } = await db.from("profiles").select("board, student_group, stage, expected_result_month").eq("id", studentId()).single();
  const { data: plan } = await db.from("plans").select("result_estimate").eq("profile_id", studentId()).single();
  const become = async (student: Partial<ResultClockInput>, known = rows) => {
    const s = { board: null, stage: "class_12", group: null, isPakistani: true, expectedResultMonth: null, today: karachiToday(), ...student } as const;
    const clock = resultClock({ ...s, history: known });
    expect((await db.from("profiles").update({ board: s.board, student_group: s.group, stage: s.stage, expected_result_month: s.expectedResultMonth }).eq("id", studentId())).error).toBeNull();
    expect((await db.from("plans").update({ result_estimate: { ...plan?.result_estimate, clock } }).eq("profile_id", studentId())).error).toBeNull();
  };
  try {
    await become({ board: "BIEK Karachi", group: "commerce" });
    await open();
    await expect(line.getByRole("listitem")).toHaveText(dates("BIEK Karachi", "hssc_part2", "commerce").map((d) => new RegExp(`^${d}`)));
    await expect(line).not.toContainText("Pre-Medical");
    await expect(line).toContainText(t.ownGroup("Commerce", false));

    // BIEK counts Computer Science as Science General
    await become({ board: "BIEK Karachi", group: "ics" });
    await open();
    await expect(line.getByRole("listitem")).toHaveText(dates("BIEK Karachi", "hssc_part2", "general_science").map((d) => new RegExp(`^${d}`)));
    await expect(line).toContainText(t.ownGroup("General Science", true));

    await become({ board: "AKU-EB (Aga Khan)", group: "pre_medical" });
    await open();
    await expect(line.getByRole("listitem")).toHaveCount(1);
    await expect(line).toContainText(t.one);

    await become({ board: "BISE Lahore", group: "pre_medical", stage: "class_11" });
    await open();
    for (const exam of ["hssc_part2", "hssc_part1"] as const) {
      await expect(line.getByRole("heading", { name: t.title("BISE Lahore", exam) })).toBeVisible();
      await expect(line.locator(`[data-exam=${exam}]`).getByRole("listitem")).toHaveText(dates("BISE Lahore", exam).map((d) => new RegExp(`^${d}`)));
    }

    // an official date, and a plan saved before the board gave it
    const official = formatDate("2027-07-28");
    await become({ board: "CAIE (Cambridge)" });
    await open();
    await expect(line).toContainText(t.official);
    await expect(line).not.toContainText(t.guide);
    await become({ board: "CAIE (Cambridge)" }, rows.filter((r) => r.year < 2027));
    await open();
    await expect(line).toContainText(t.nowOfficial(official));

    await become({ board: "BISE Turbat", group: "pre_medical", expectedResultMonth: "2027-08-01" });
    await open();
    for (const text of [t.student, t.none("BISE Turbat")]) await expect(line).toContainText(text);
    await become({ expectedResultMonth: "2027-08-01" });
    await open();
    for (const text of [t.student, t.unlisted]) await expect(line).toContainText(text);

    await become({ board: "FBISE", stage: "finished" });
    await openPlan(page);
    await expect(line).toHaveCount(0);
  } finally {
    await db.from("profiles").update(was ?? {}).eq("id", studentId());
    await db.from("plans").update({ result_estimate: plan?.result_estimate }).eq("profile_id", studentId());
  }
});

test("the lane bar stays under the header and jumps to a lane; the next deadlines come soonest first", async ({ page }) => {
  await openPlan(page);
  const bar = page.getByRole("navigation", { name: "Parts of your plan" });
  await bar.getByRole("link", { name: /^Next cycle/ }).tap();
  await expect(bar.getByRole("link", { name: /^Next cycle/ })).toHaveAttribute("aria-current", "location");
  await expect(lane(page, "next").getByRole("heading", { name: "Next cycle" })).toBeInViewport();
  await expect(bar).toBeInViewport({ ratio: 1 });
  const days = (await page.getByRole("region", { name: "Your next deadlines" }).getByText(/days? left|Closes today/).allInnerTexts()).map((text) => parseInt(text) || 0);
  expect(days.length).toBeGreaterThan(0);
  expect(days).toEqual(days.toSorted((a, b) => a - b));
});

test("a scholarship opens from the plan, and only from the student's own plan", async ({ page }) => {
  await openPlan(page);
  const first = lane(page, "now").getByRole("article").first();
  const name = await first.getByRole("heading").innerText();
  await first.getByRole("heading").getByRole("link").tap();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name.replace(/\s+/g, " "));
  for (const part of ["What it covers", "Are you ready for it?", "Why it was picked"]) await expect(page.getByRole("heading", { name: part })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the official page" })).toHaveAttribute("href", /^https?:\/\//);
  await expect(page.getByText(/^Last checked \d+ \w+ \d{4}$/)).toBeVisible();
  await expect(launcher(page)).toHaveCount(0);
  await page.goto("/s/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "This scholarship isn't in your plan" })).toBeVisible();
});

test("Show all opens the category on its own page, with every scholarship in it and a way back", async ({ page }) => {
  await openPlan(page);
  let opened = 0;
  for (const [group, title] of [["now", "Apply now"], ["next", "Next cycle"]]) {
    const more = lane(page, group).getByRole("link", { name: new RegExp(`^${title}: Show all \\d+$`) });
    if ((await more.count()) === 0) continue; // a short category is already complete on the plan
    opened++;
    const all = Number((await more.innerText()).match(/\d+/)?.[0]);
    const first = await lane(page, group).getByRole("article").first().getByRole("heading").innerText();
    expect(await lane(page, group).getByRole("article").count()).toBeLessThan(all);
    await more.tap();
    await page.waitForURL(`**${planPath}/${group}`);
    // Next keeps the page before in the document, hidden
    const main = page.locator("main").filter({ visible: true });
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(`${title}${all}`);
    await expect(main.getByRole("article")).toHaveCount(all);
    await expect(main.getByRole("article").first().getByRole("heading")).toHaveText(first.replace(/\s+/g, " "));
    await expect(page).toHaveTitle(new RegExp(`^${title} \\|`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    for (const target of await main.locator("button:visible, a:visible:not(h3 a)").all()) {
      expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
    }
    await main.getByRole("link", { name: "Your plan" }).tap();
    await page.waitForURL(`**${planPath}`);
    await expect(lane(page, group).getByRole("article").first()).toBeVisible();
  }
  expect(opened).toBeGreaterThan(0);
});

test("a category's page keeps the plan's filter, leads to the other categories, and opens only for its own student", async ({ page, browser }) => {
  await openPlan(page);
  await page.getByRole("button", { name: "No upfront cost" }).tap();
  const more = page.locator("main").getByRole("link", { name: /: Show all \d+$/ }).first();
  if (await more.count()) await expect(more).toHaveAttribute("href", /\?free=1$/);

  await page.goto(`${planPath}/next?free=1`);
  const main = page.locator("main").filter({ visible: true });
  const filter = main.getByRole("button", { name: "No upfront cost" });
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  const few = await main.getByRole("article").count();
  await expect.poll(async () => {
    if ((await filter.getAttribute("aria-pressed")) === "true") await filter.tap();
    return filter.getAttribute("aria-pressed");
  }).toBe("false");
  expect(await main.getByRole("article").count()).toBeGreaterThanOrEqual(few);

  const tabs = main.getByRole("navigation", { name: "Parts of your plan" });
  await expect(tabs.getByRole("link", { name: /^Next cycle/ })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: /^Apply now/ }).tap();
  await page.waitForURL(`**${planPath}/now`);
  await expect(page.locator("main").filter({ visible: true }).getByRole("heading", { level: 1 })).toHaveText(/^Apply now\d+$/);

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(`${planPath}/now`);
  await expect(stranger.getByRole("heading", { level: 1 })).toHaveText(messages.plan.missing);
  await expect(stranger.getByRole("article")).toHaveCount(0);
  await stranger.context().close();
});

test("extra 1, what-if: a deadline inside the 2 late weeks changes lane, and the saved plan stays", async ({ page }) => {
  await page.goto(`${planPath}/next`);
  // A scholarship that needs the final result and still has its deadline ahead. The saved result date is
  // moved to 5 days before it, so a result 2 weeks later misses it.
  await expect(page.getByRole("article").first()).toBeVisible();
  const waiting = page.getByRole("article").filter({ hasText: "This year's deadline:" }).first();
  test.skip((await waiting.count()) === 0, "no open scholarship in the plan needs the final result today");
  const name = await waiting.getByRole("heading").innerText();
  const deadline = new Date(`${(await waiting.innerText()).match(/This year's deadline: (.+)/)?.[1]} UTC`).toISOString().slice(0, 10);
  const db = own();
  const { data } = await db.from("plans").select("result_estimate").eq("profile_id", studentId()).single();
  const saved = data?.result_estimate;
  const resultDate = addDays(deadline, -5);
  const moved = { clock: { ...saved.clock, resultDate }, lanes: { ...saved.lanes, resultDate } };
  expect((await db.from("plans").update({ result_estimate: moved }).eq("profile_id", studentId())).error).toBeNull();
  try {
    await openPlan(page);
    const card = (where: string) => lane(page, where).getByRole("article").filter({ hasText: name });
    await expect(card("after")).toBeVisible();
    await page.getByRole("switch", { name: /What if my result is late/ }).tap();
    await expect(card("next")).toContainText("What if: was in After your result");
    await expect(card("after")).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "After your result → Next cycle" })).toContainText(name);
    // nothing was saved, and the switch puts it back
    expect((await db.from("plans").select("result_estimate").eq("profile_id", studentId()).single()).data?.result_estimate).toEqual(moved);
    await page.getByRole("switch", { name: /What if my result is late/ }).tap();
    await expect(card("after")).toBeVisible();
  } finally {
    await db.from("plans").update({ result_estimate: saved }).eq("profile_id", studentId());
  }
});

test("extra 4, calendar: the student chooses what goes in, and the .ics has only that, with alerts", async ({ page }) => {
  // a student who also wants computer science, so more competitions fit than the plan shows
  const { data: was } = await own().from("profiles").select("fields").eq("id", studentId()).single();
  await own().from("profiles").update({ fields: ["computer_science"] }).eq("id", studentId());
  await openPlan(page);
  const varies = await lane(page, "varies").getByRole("heading", { level: 3 }).allInnerTexts();
  const first = await lane(page, "now").getByRole("heading", { level: 3 }).first().innerText();
  await page.getByRole("button", { name: "Add to calendar" }).tap();
  const picker = page.locator("#calendar-panel");
  const t = messages.calendarPanel;
  const box = (name: string) => picker.getByRole("checkbox", { name });
  const total = Number(/\d+/.exec(await picker.getByRole("button", { name: /^Add \d+ dates$/ }).innerText())?.[0]);
  // one scholarship out, and one competition in that the plan doesn't show
  await expect(box(first)).toBeChecked();
  const second = await lane(page, "now").getByRole("heading", { level: 3 }).nth(1).innerText();
  await box(second).uncheck();
  await picker.locator("summary").tap();
  const extra = picker.locator("details").getByRole("checkbox").first();
  const addBox = await picker.getByRole("button", { name: /^Add \d+ dates$/ }).boundingBox();
  const chatBox = await page.locator(".chat-launcher").boundingBox();
  if (addBox && chatBox) expect(addBox.y + addBox.height <= chatBox.y || addBox.y >= chatBox.y + chatBox.height).toBe(true);
  await expect(extra).not.toBeChecked();
  await extra.check();
  const added = (await picker.locator("details li").first().innerText()).split("\n")[0];
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const waiting = page.waitForEvent("download");
  await picker.getByRole("button", { name: /^Add \d+ dates$/ }).tap();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe("ufuqly-plan.ics");
  const ics = (await readFile(await file.path(), "utf8")).replace(/\r\n /g, "");
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(ics).toContain("SUMMARY:Your board result is expected");
  expect(ics).toContain(`SUMMARY:Deadline: ${first.replace(/,/g, "\\,")}`);
  expect(ics).toContain(`SUMMARY:Competition deadline: ${added.replace(/,/g, "\\,")}`);
  expect(ics).not.toContain(second.replace(/,/g, "\\,"));
  expect(ics.match(/BEGIN:VEVENT/g)?.length).toBeLessThanOrEqual(total);
  for (const alert of ["-P30D", "-P7D", "-P1D"]) expect(ics).toContain(`TRIGGER:${alert}`);
  for (const name of varies) expect(ics).not.toContain(name);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  for (const [, date] of ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)) expect(date >= today).toBe(true);

  // the choices are saved with the plan: they are still there after a reload
  await expect(picker.getByRole("status")).toHaveText(t.saving.saved);
  await openPlan(page);
  await page.getByRole("button", { name: "Add to calendar" }).tap();
  await expect(box(first)).toBeChecked();
  await expect(box(second)).not.toBeChecked();
  await picker.locator("summary").tap();
  await expect(extra).toBeChecked();

  // with nothing chosen there is nothing to add
  for (const title of [t.scholarships, t.competitions]) {
    await picker.getByRole("button", { name: `${t.all}: ${title}` }).or(picker.getByRole("button", { name: `${t.none}: ${title}` })).tap();
    const clear = picker.getByRole("button", { name: `${t.none}: ${title}` });
    if (await clear.isVisible()) await clear.tap();
  }
  await extra.uncheck();
  await box(messages.calendar.result).uncheck();
  await expect(picker.getByRole("button", { name: t.add(0) })).toBeDisabled();
  await expect(picker.getByRole("status")).toHaveText(t.saving.saved);
  await own().from("plans").update({ calendar_choices: {} }).eq("profile_id", studentId());
  await own().from("profiles").update({ fields: was?.fields }).eq("id", studentId());
});

test("the to-do list: ticks are saved, count on the plan, and never show on the shared link", async ({ page, browser }) => {
  const t = messages.todo;
  await openPlan(page);
  const card = lane(page, "now").getByRole("article").first();
  const link = card.getByRole("link", { name: /^To-do list for/ });
  const total = Number(/of (\d+) done/.exec(await link.innerText())?.[1]);
  expect(total).toBeGreaterThan(1);
  await expect(link).toHaveText(t.link(0, total));
  await link.tap();
  const list = page.locator("#todo");
  const count = list.getByRole("status");
  await expect(list.getByRole("heading", { name: t.title })).toBeInViewport();
  await expect(list.getByRole("checkbox")).toHaveCount(total);
  for (const label of await list.locator("label").all()) expect((await label.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // a tick that can't be saved goes back, and says so
  await page.route("**/s/*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await list.getByRole("checkbox", { name: t.apply }).click();
  await expect(list.getByRole("alert")).toHaveText(t.failed);
  await expect(count).toHaveText(t.count(0, total));
  await page.unroute("**/s/*");

  // two quick ticks are both kept
  await list.getByRole("checkbox", { name: t.apply }).check();
  await list.getByRole("checkbox", { name: t.papers.title }).check();
  await expect(count).toHaveText(t.count(2, total));
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const saved = async () => (await own().from("plans").select("items, result_estimate, confidence, share_token, todo_done").eq("profile_id", studentId()).single()).data;
  await expect.poll(async () => (await saved())?.todo_done).toEqual({ [`apply:${id}`]: true, papers: true });
  await page.goBack();
  await expect(link).toHaveText(t.link(2, total));
  // the attested papers are the same for every scholarship, so they count on the next card too
  await expect(lane(page, "now").getByRole("article").nth(1).getByRole("link", { name: /^To-do list for/ })).toHaveText(/1 of \d+ done/);

  // a rebuilt plan and a reload keep them
  const plan = await saved();
  await savePlan(own(), studentId(), { items: plan?.items, result_estimate: plan?.result_estimate, confidence: plan?.confidence });
  await page.goto(`/s/${id}`);
  await expect(count).toHaveText(t.count(2, total));
  await expect(list.getByRole("checkbox", { name: t.apply })).toBeChecked();
  await list.getByRole("checkbox", { name: t.apply }).uncheck();
  await expect.poll(async () => (await saved())?.todo_done).toEqual({ papers: true });

  const parent = await browser.newPage();
  const body = await (await parent.goto(`/share/${plan?.share_token}`))?.text();
  await expect(parent.getByRole("heading", { name: "Can apply now" })).toBeVisible();
  for (const word of ["todo_done", `apply:${id}`, "To-do list:"]) expect(body, word).not.toContain(word);
  await parent.close();
  await own().from("plans").update({ todo_done: {} }).eq("profile_id", studentId());
});

test("extra 6, sharing: the WhatsApp link opens in a fresh browser, with no profile fields in the response", async ({ page, browser }) => {
  await openPlan(page);
  const whatsapp = new URL((await page.getByRole("link", { name: "Share on WhatsApp" }).getAttribute("href")) as string);
  expect(whatsapp.origin).toBe("https://wa.me");
  const share = whatsapp.searchParams.get("text")?.match(/https?:\S+\/share\/[0-9a-f]{64}$/)?.[0] as string;
  expect(share).toBeTruthy();

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const parent = await context.newPage();
  const body = await (await parent.goto(share))?.text();
  await expect(parent.getByText("Fully funded")).toBeVisible();
  await expect(parent.getByText("Free to apply")).toBeVisible();
  await expect(parent.getByText("Every link goes to the official site. Ufuqly never charges fees or asks for payment.")).toBeVisible();
  await expect(parent.getByText(/^Board result expected around/)).toBeVisible();
  await expect(parent.getByRole("heading", { name: "Can apply now" })).toBeVisible();
  await expect(launcher(parent)).toHaveCount(0);
  for (const secret of [studentId(), "FBISE", "88%", "pre_medical", "Pre-Medical", "class_12", "marks", "birth", "budget", "isPakistani", "email", "IELTS", '"score"', '"parts"']) {
    expect(body, secret).not.toContain(secret);
  }
  expect(await parent.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await parent.goto(`${new URL(share).origin}/share/${"0".repeat(64)}`);
  await expect(parent.getByRole("heading", { name: "This link doesn't open a plan" })).toBeVisible();
  await context.close();
});

test("extra 7, no upfront cost: keeps only free applications with no test left to take", async ({ page }) => {
  await openPlan(page);
  const chip = page.getByRole("button", { name: "No upfront cost" });
  const count = async () => Number((await page.getByText(/^\d+ scholarships?/).innerText()).match(/\d+/)?.[0]);
  const all = await count();
  // away from the launcher: a phone's browser moves a tap that lands beside it onto it
  await chip.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await chip.tap();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  const free = await count();
  expect(free).toBeGreaterThan(0);
  expect(free).toBeLessThan(all);
  for (const text of await page.getByRole("article").allInnerTexts()) expect(text).not.toMatch(/Still needed|You may need|too low|PKR|\$/);
  await chip.tap();
  expect(await count()).toBe(all);
});

test("extra 8, while you wait: Next cycle cards name up to 2 competitions with their official links", async ({ page }) => {
  await openPlan(page);
  const cards = lane(page, "next").getByRole("article").filter({ hasText: "While you wait:" });
  expect(await cards.count()).toBeGreaterThan(0);
  const seen: string[] = [];
  for (const card of await cards.all()) {
    const links = card.getByRole("listitem").getByRole("link");
    expect(await links.count()).toBeGreaterThan(0);
    expect(await links.count()).toBeLessThanOrEqual(2);
    for (const link of await links.all()) seen.push((await link.getAttribute("href")) as string);
  }
  expect(seen.every((href) => /^https?:\/\//.test(href))).toBe(true);
  expect(new Set(seen).size).toBe(seen.length); // no competition twice
  await expect(lane(page, "now").getByText("While you wait:")).toHaveCount(0);
});

test("the panel fits the phone, everything in it is big enough to tap, and it leads to the full chat page", async ({ page }) => {
  await openPlan(page);
  await launcher(page).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
  const box = await page.locator("[data-phase]").boundingBox();
  expect(box?.width).toBe(374); // 8px each side
  expect(box?.height).toBeGreaterThan(844 * 0.85);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await panel(page).locator("a, button, textarea").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
  await panel(page).getByRole("link", { name: "Open the full chat page" }).tap();
  await expect(chatPage(page)).toBeVisible();
});

test("the plan page's chat: a changed detail shows the summary card, and confirming it builds the plan again", async ({ page }) => {
  await openPlan(page);
  await launcher(page).tap();
  await expect(panel(page)).toContainText("Ask me anything about your plan");
  await chips(page).getByRole("button", { name: "Change my details" }).tap();
  await page.getByRole("button", { name: /^Countries/ }).tap();
  await chips(page).getByRole("button", { name: "United States" }).tap();
  await chips(page).getByRole("button", { name: "Done" }).tap();
  await expect(page.getByRole("button", { name: /^Countries.*United States/ }).last()).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed", { timeout: 30_000 });
  await expect(lane(page, "now").getByRole("article").first()).toContainText("USA");
  const { data } = await own().from("profiles").select("countries, marks_pct").eq("id", studentId()).single();
  expect(data).toEqual({ countries: ["USA"], marks_pct: 88 });
});

/** The levels of the records saved in a student's plan, read by the server. */
async function levelsIn(planId: string): Promise<string[]> {
  const server = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });
  const { data: plan } = await server.from("plans").select("items").eq("profile_id", planId).single();
  const { data } = await server.from("scholarships").select("level").in("id", (plan?.items as { id: string }[]).map((i) => i.id));
  return (data ?? []).map((r) => r.level as string);
}

test("/compete puts what fits the student first, says why, and forgets it for another class", async ({ page }) => {
  const t = messages.compete;
  await page.goto("/compete");
  await page.waitForFunction(() => Object.keys(document.querySelector("main [aria-pressed]") ?? {}).some((k) => k.startsWith("__reactProps")));
  const main = page.locator("main").filter({ visible: true });
  await expect(main.getByText(`${messages.chat.stages.class_12}, ${messages.chat.groups.pre_medical}, ${messages.chat.fields.medicine}`)).toBeVisible();
  await expect(main.getByRole("heading", { name: t.groups.you })).toBeVisible();
  const first = main.locator("[data-group=you]").getByRole("article");
  expect(await first.count()).toBeGreaterThan(0);
  // NSTC takes Class 9 to 11, so a Class 12 student sees neither its route nor its cards
  await expect(main.getByRole("region", { name: t.nstc.title })).toHaveCount(0);
  for (const card of await first.all()) await expect(card).toContainText(t.card.fits(messages.chat.groups.pre_medical));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // the next pages come from the same student's list, and the address says nothing about them
  const [next] = await Promise.all([page.waitForRequest(/\/api\/competitions/), main.getByRole("button", { name: t.more }).tap()]);
  expect(Object.fromEntries(new URL(next.url()).searchParams)).toEqual({ page: "1", class: "12", mine: "1" });
  await expect(main.getByRole("heading", { name: t.groups.more })).toBeVisible();
  const names = await main.getByRole("article").getByRole("heading").allInnerTexts();
  expect(new Set(names).size).toBe(names.length);
  const loaded = () => expect(main.locator("[aria-busy=true]")).toHaveCount(0);
  await loaded();
  while (await main.getByRole("button", { name: t.more }).isVisible()) {
    const before = await main.getByRole("article").count();
    await main.getByRole("button", { name: t.more }).tap();
    await expect.poll(() => main.getByRole("article").count()).toBeGreaterThan(before);
    await loaded();
  }
  await expect(main.locator("[data-group=other]")).toHaveCount(0);
  await expect(main.getByRole("article").filter({ hasText: "NSTC" })).toHaveCount(0);

  // a medical student gets only hackathons about health
  await main.getByRole("button", { name: t.types.hackathons }).tap();
  await expect.poll(async () => (await main.getByRole("article").allInnerTexts()).every((text) => /hack/i.test(text) && /health|medic|bio/i.test(text))).toBe(true);
  await main.getByRole("button", { name: t.types.allLabel }).tap();

  await main.getByRole("button", { name: "Class 10" }).tap();
  await expect(main.getByRole("heading", { name: t.groups.open(10) })).toBeVisible();
  await expect(main.locator("[data-group=you]")).toHaveCount(0);

  await main.getByRole("button", { name: t.types.hackathons }).tap();
  await expect.poll(async () => (await main.getByRole("article").allInnerTexts()).every((text) => /hack/i.test(text))).toBe(true);
});

test("the Master's path: only Master's and Both records, in degree words; everyone else never gets a Master's-only one", async ({ browser }) => {
  const made = await makePlan(browser, {
    birthYear: 2004, stage: "bachelors", resultMonth: addDays(karachiToday(), 200).slice(0, 7), cgpa: 3.4,
    countries: ["GB", "TR", "EU"], fields: ["engineering"], budget: "1_to_5_lakh", english: { test: "ielts", score: 7 }, sat: null,
  });
  const context = await browser.newContext({ storageState: made.state });
  const id = made.path.split("/").at(-1) as string;
  try {
    const page = await context.newPage();
    await page.goto(made.path);
    await expect(page.getByRole("heading", { name: messages.plan.degree.student })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("IBCC");
    await expect(page.locator("main")).not.toContainText("board result");
    await expect(page.getByText(messages.plan.clock.past.label)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const levels = await levelsIn(id);
    expect(levels).toContain("masters");
    expect(new Set(levels)).not.toContain("bachelors");
  } finally {
    const mine = createServerClient(url, key, { cookies: { getAll: () => made.state.cookies, setAll: () => {} } });
    await mine.from("profiles").delete().eq("id", id);
    await context.close();
  }
  const others = await levelsIn(studentId());
  expect(others.length).toBeGreaterThan(0);
  expect(new Set(others)).not.toContain("masters");
});

test("records and plans stay on the server: the public key alone gets nothing", async () => {
  const stranger = createClient(url, key, { auth: { persistSession: false } });
  for (const [name, args] of [
    ["plan_candidates", { p_levels: ["bachelors"] }],
    ["plan_records", { p_ids: [] }],
    ["plan_competitions", {}],
    ["shared_plan", { p_token: "0".repeat(64) }],
  ] as const) {
    const { data, error } = await stranger.rpc(name, { p_key: "not-the-key", ...args });
    expect(data, name).toBeNull();
    expect(error?.code, name).toBe("42501");
  }
  expect((await stranger.from("plans").select("share_token")).data ?? []).toEqual([]);
});
