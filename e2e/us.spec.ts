import { messages } from "../src/messages/en";
// The US path, reminders and settings, at 390px. One student chats with the real chat route by chips only
// (no Gemini) and gets a real plan. GradBuddy's recorded answers are put in that student's own cache, and a
// visitor's were saved when the site was built, so nothing here calls GradBuddy. The daily run gets a fake
// sender, so nothing is emailed.
import { readFileSync } from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { karachiToday } from "../src/core/dates";
import { collegeSchema, matchMajor, toCost, usd, type CollegeCost } from "../src/core/gradbuddy";
import { planDeadlines, reminderChanges, type SavedReminder } from "../src/core/reminders";
import type { FieldKey } from "../src/core/requirements";
import { answerKey, gradbuddyEnv } from "../src/lib/gradbuddy/service";
import { loadPlan, loadProfile, planCompetitions } from "../src/lib/plan/data";
import { sendReminders, stopToken, type RunDeps } from "../src/lib/reminders/run";
import { chips, facts, launcher, makePlan } from "./chat";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
const serverKey = process.env.SERVER_RECORDS_KEY as string;

// example.com is reserved for tests: no person has this address.
const EMAIL = "ufuqly-test@example.com";
const FIELDS: FieldKey[] = ["computer_science"];
const recorded = (name: string) => JSON.parse(readFileSync(`src/core/gradbuddy/recorded/${name}.json`, "utf8"));
const amherst = collegeSchema.parse(recorded("college-164465"));
const cost = (answer: string): CollegeCost => toCost(recorded(answer), amherst.name, matchMajor(amherst.majors, FIELDS));

let session: Awaited<ReturnType<BrowserContext["storageState"]>>;
let student = "";
/** The student's own database client: their rows only (RLS). */
const own = () => createServerClient(url, key, { cookies: { getAll: () => session.cookies, setAll: () => {} } });

async function rows(table: "profiles" | "plans" | "reminders" | "gradbuddy_cache") {
  const { data, error } = await own().from(table).select("*").eq(table === "profiles" ? "id" : "profile_id", student);
  expect(error, table).toBeNull();
  return data as Record<string, unknown>[];
}

/** What the plan says today, and the changes its saved reminders would still need. */
async function reminderState() {
  const db = own();
  const at = { db, serverKey };
  const [profile, plan, competitions, saved] = await Promise.all([loadProfile(db, student), loadPlan(at, student), planCompetitions(at), rows("reminders")]);
  if (!profile || !plan) throw new Error("no plan");
  const today = karachiToday();
  return { plan, today, saved, changes: reminderChanges(saved as unknown as SavedReminder[], planDeadlines(plan, competitions, profile, today, messages), today) };
}

/** The rows are written after the reply, so the student never waits for them. */
const remindersMatchPlan = () => expect.poll(async () => (await reminderState()).changes, { timeout: 40_000 }).toEqual({ add: [], remove: [] });

async function seedCost(unitid: string, campusJob: boolean, body: CollegeCost) {
  const request_hash = answerKey({ unitid, fields: FIELDS, campusJob }, gradbuddyEnv().partner);
  const row = { profile_id: student, college_unitid: unitid, request_hash, response: body, fetched_at: new Date().toISOString() };
  expect((await own().from("gradbuddy_cache").upsert(row, { onConflict: "profile_id,request_hash" })).error).toBeNull();
}

/** Opens a page and waits until React has taken over the button, so a tap counts. */
async function openReady(page: Page, path: string, button: string | RegExp) {
  await page.goto(path);
  const target = page.getByRole("button", { name: button });
  await expect.poll(() => target.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
  return target;
}

/** To the middle first: on the plan page the chat launcher covers the bottom of the screen. */
async function tap(target: ReturnType<Page["getByRole"]>) {
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await target.tap();
}

async function fitsPhone(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await page.locator("main button:visible, main a:visible:not(h3 a), main input:not([type=checkbox]):visible, main label:has([type=checkbox]):visible").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
}

async function turnOn(page: Page) {
  await tap(await openReady(page, `/plan/${student}`, "Email me reminders"));
  await page.getByLabel("Your email address").fill(EMAIL);
  await tap(page.getByRole("button", { name: "Turn on reminders" }));
  await expect(page.getByText("Reminders are on for u•••@example.com")).toBeVisible({ timeout: 15_000 });
  await remindersMatchPlan();
}

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context }) => {
  if (session) await context.addCookies(session.cookies);
});

test.afterAll(async () => {
  if (student) expect((await own().from("profiles").delete().eq("id", student)).error).toBeNull();
});

test("chat to plan to a US college: the gap by year, the ways to close it and the link to GradBuddy", async ({ page, context }) => {
  const answers: Record<string, string[]> = {
    intro: ["Ask me step by step"],
    birthYear: ["2008"],
    board: ["FBISE"],
    group: ["Pre-Engineering"],
    stage: ["Class 12 (2nd Year)"],
    marks: ["I don't know"],
    countries: ["United States", "China", "Done"], // China has records with deadline_varies
    fields: ["Computer science", "Done"],
    budget: ["PKR 1 to 5 lakh a year"],
    english: ["IELTS 6.5"],
    sat: ["Yes", "No score yet"], // asked only for US colleges; after Yes it asks for the score
  };
  await page.goto("/start");
  for (let i = 0; i < 14; i++) {
    await expect(page.getByText("Ufuqly is typing")).toBeHidden({ timeout: 25_000 });
    const question = (await chips(page).getAttribute("data-question")) ?? "";
    if (question === "summary") break;
    for (const label of answers[question]) await chips(page).getByRole("button", { name: label, exact: true }).tap();
  }
  await page.getByRole("button", { name: "Looks right" }).tap();
  await page.waitForURL(/\/plan\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  student = page.url().split("/").at(-1) as string;
  session = await context.storageState();

  const link = page.getByRole("link", { name: /^What it costs: / }).first();
  const path = (await link.getAttribute("href")) as string;
  const unitid = path.split("/").at(-1) as string;
  const years = cost("plan-years");
  await seedCost(unitid, false, years);

  // the scholarship's own page has the short card
  const card = page.getByRole("article").filter({ has: page.locator(`a[href="${path}"]`) }).first();
  await tap(card.getByRole("heading").getByRole("link"));
  await expect(page.locator("[data-gap=years]")).toBeVisible({ timeout: 20_000 }); // it streams in after the page
  await expect(launcher(page)).toHaveCount(0);
  await fitsPhone(page);
  await tap(page.getByRole("link", { name: "See costs and ways to close the gap" }));

  await page.waitForURL(`**${path}`);
  // Next keeps the page before in the document, hidden
  const college = page.locator("main").filter({ visible: true });
  await expect(college.getByRole("heading", { level: 1, name: "What it costs" })).toBeVisible();
  if (years.gap?.kind !== "years") throw new Error("not a yearly gap");
  const gap = college.locator("[data-gap=years]");
  await expect(gap).toContainText(usd(years.gap.total));
  for (const year of years.gap.years) await expect(gap).toContainText(`Year ${year.year}${usd(year.amount)}`);
  await expect(college.getByText(years.title, { exact: true })).toBeVisible();
  await expect(college.getByText(years.lead, { exact: true })).toBeVisible();
  // every fix GradBuddy gave but the private loan, which the recorded answer does have
  const given = recorded("plan-years").explanation.fixes as { key: string; title: string }[];
  expect(given.some((fix) => fix.key === "private")).toBe(true);
  for (const fix of given) await expect(college.getByRole("heading", { name: fix.title, exact: true })).toHaveCount(fix.key === "private" ? 0 : 1);
  await expect(college.getByRole("link", { name: "See the full plan on GradBuddy" })).toHaveAttribute("href", years.link.url);
  await expect(college.getByText(years.link.note)).toBeVisible();
  // extra 2: the breakdown and first-year pay
  for (const amount of Object.values(years.costs)) await expect(college.locator("dd", { hasText: usd(amount) }).first()).toBeVisible();
  await expect(college.getByText(usd(years.pay?.amount as number), { exact: true })).toBeVisible();
  await expect(launcher(page)).toHaveCount(0);
  await fitsPhone(page);
});

test("extra 3, campus job: the button shows the smaller gap, and a second tap goes back", async ({ page }) => {
  const [{ college_unitid: unitid }] = await rows("gradbuddy_cache");
  const [before, after] = [cost("plan-years"), cost("plan-years-campus-job")];
  if (before.gap?.kind !== "years" || after.gap?.kind !== "years") throw new Error("not a yearly gap");
  expect(after.job).toBe(3000);
  await seedCost(unitid as string, true, after);
  const button = await openReady(page, `/us/${unitid}`, "If you work on campus");
  await expect(page.locator("[data-gap]")).toContainText(usd(before.gap.total)); // nothing changes until the tap
  await tap(button);
  await expect(page.locator("[data-gap]")).toContainText(usd(after.gap.total));
  await expect(page.getByText(`The gap becomes ${usd(after.gap.total)}, which is ${usd(before.gap.total - after.gap.total)} less.`)).toBeVisible();
  await expect(page.getByText("Campus job (example)")).toBeVisible();
  await tap(button);
  await expect(page.locator("[data-gap]")).toContainText(usd(before.gap.total));
});

test("a monthly gap shows the budget against what the loans need", async ({ page }) => {
  const [{ college_unitid: unitid }] = await rows("gradbuddy_cache");
  const monthly = cost("plan-monthly");
  if (monthly.gap?.kind !== "monthly") throw new Error("not a monthly gap");
  await seedCost(unitid as string, false, monthly);
  await page.goto(`/us/${unitid}`);
  const gap = page.locator("[data-gap=monthly]");
  for (const part of ["Short each month after you graduate", usd(monthly.gap.gap), `You could pay${usd(monthly.gap.budget)}`, `The loans need${usd(monthly.gap.need)}`]) await expect(gap).toContainText(part);
  const given = recorded("plan-monthly").explanation.fixes as { key: string; title: string }[];
  for (const fix of given) await expect(page.getByRole("heading", { name: fix.title, exact: true })).toHaveCount(fix.key === "private" ? 0 : 1);
  await fitsPhone(page);
});

test("the list of US colleges has the student's own first", async ({ page }) => {
  const { plan } = await reminderState();
  const own = plan.items.flatMap((i) => plan.records.find((r) => r.id === i.id)?.college_unitid ?? []).sort();
  expect(own.length).toBeGreaterThan(0);
  await page.goto("/us");
  await expect(page.getByRole("heading", { name: messages.us.index.own })).toBeVisible();
  const links = await page.locator("main ul").first().getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href")?.split("/").at(-1)));
  expect(links.sort()).toEqual(own);
  await fitsPhone(page);
});

test("a student who didn't choose the US sees no US college, on the list or by its address", async ({ browser }) => {
  const made = await makePlan(browser, { ...facts, countries: ["AU"] });
  const context = await browser.newContext({ storageState: made.state });
  try {
    const page = await context.newPage();
    const main = page.locator("main").filter({ visible: true });
    await page.goto(made.path);
    for (const text of await main.getByRole("article").allInnerTexts()) expect(text).toContain("Australia");
    await page.goto("/us");
    await expect(main.getByText(messages.us.index.notChosen)).toBeVisible();
    await expect(main.locator('a[href^="/us/"]')).toHaveCount(0);
    await main.getByRole("link", { name: messages.us.index.change }).tap();
    await expect(page).toHaveURL(made.path);
    const [{ college_unitid: unitid }] = await rows("gradbuddy_cache");
    await page.goto(`/us/${unitid}`);
    await expect(main.getByText(messages.us.index.notChosen)).toBeVisible();
    await expect(page.locator("[data-gap]")).toHaveCount(0);
  } finally {
    const mine = createServerClient(url, key, { cookies: { getAll: () => made.state.cookies, setAll: () => {} } });
    await mine.from("profiles").delete().eq("id", made.path.split("/").at(-1) as string);
    await context.close();
  }
});

test("without a plan: every US college with its cost in the first HTML, and one college for an example subject", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const html = await (await context.request.get("/us")).text();
  expect(html).toContain(messages.us.index.lead);
  expect(new Set(html.match(/href="\/us\/\d+"/g)).size).toBeGreaterThan(10);
  expect(html.match(/\$\d{2,3},\d{3}/g)?.length).toBeGreaterThan(20); // a year and first-year pay

  await page.goto("/us");
  const first = page.locator("main ul").first().getByRole("link").first();
  const year = (await first.innerText()).match(/\$[\d,]+/g)?.at(-1) as string;
  const path = (await first.getAttribute("href")) as string;
  await fitsPhone(page);
  await first.tap();
  await page.waitForURL(`**${path}`);
  const college = page.locator("main").filter({ visible: true });
  await expect(college.locator("[data-gap]")).toBeVisible({ timeout: 20_000 });
  await expect(college.getByText(year).first()).toBeVisible();
  await expect(college.getByText(/ is just an example\. /)).toBeVisible();
  await expect(college.getByRole("link", { name: "See the full plan on GradBuddy" })).toHaveAttribute("href", /^https:\/\//);
  await expect(college.getByRole("link", { name: messages.shared.start })).toHaveAttribute("href", "/start");
  await expect(college.getByRole("button", { name: "Save" })).toHaveCount(0);
  await fitsPhone(page);
  expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);

  // GradBuddy is only ever asked about the colleges in our records
  await page.goto("/us/100000");
  await expect(page.getByRole("heading", { name: messages.us.missing })).toBeVisible();
  const ask = async (unitid: string) => (await context.request.post("/api/gradbuddy", { data: { unitid } })).status();
  expect([await ask("100000"), await ask("x"), await ask(path.split("/").at(-1) as string)]).toEqual([404, 400, 200]);
  await context.close();
});

test("reminders: turned on from the plan, for every open deadline and never for deadline_varies", async ({ page }) => {
  // a wrong address is refused, and nothing is stored
  await tap(await openReady(page, `/plan/${student}`, "Email me reminders"));
  await page.getByLabel("Your email address").fill("not an email");
  await tap(page.getByRole("button", { name: "Turn on reminders" }));
  await expect(page.getByText("That email address doesn't look right. Check it and try again.")).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });

  await turnOn(page);
  await fitsPhone(page);
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true });
  const { plan, today, saved } = await reminderState();
  expect(saved.length).toBeGreaterThan(0);
  expect(saved.every((r) => (r.send_on as string) >= today && r.sent === false)).toBe(true);
  const never = plan.records.filter((r) => r.deadline_varies || (r.deadline !== null && r.deadline < today)).map((r) => r.id);
  expect(plan.records.some((r) => r.deadline_varies)).toBe(true);
  expect(saved.filter((r) => never.includes(r.item_id as string))).toEqual([]);
});

test("changing a detail in the chat keeps the opt-in, and the new plan brings its own reminders", async ({ page }) => {
  // the plan holds every open scholarship that fits, so other countries add none: one loses its reminders here, and only the new plan brings them back
  const lost = (await rows("reminders")).find((r) => r.item_kind === "scholarship")?.item_id as string;
  const of = async () => (await rows("reminders")).filter((r) => r.item_id === lost).length;
  const before = await of();
  expect((await own().from("reminders").delete().eq("item_id", lost)).error).toBeNull();
  expect(await of()).toBe(0);
  await tap(await openReady(page, `/plan/${student}`, "Chat with Ufuqly"));
  await chips(page).getByRole("button", { name: "Change my details" }).tap();
  await page.getByRole("button", { name: /^Countries/ }).tap();
  await chips(page).getByRole("button", { name: "United Kingdom" }).tap();
  await chips(page).getByRole("button", { name: "Türkiye" }).tap();
  await chips(page).getByRole("button", { name: "Done" }).tap();
  await expect(page.getByRole("button", { name: /^Countries.*United Kingdom/ }).last()).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed", { timeout: 30_000 });
  await expect(page.getByText("Reminders are on for u•••@example.com")).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true });
  await remindersMatchPlan();
  expect(await of()).toBe(before);
});

test("a deadline taken out of the calendar gets no reminders, and putting it back brings them back", async ({ page }) => {
  const { plan } = await reminderState();
  const id = (await rows("reminders")).find((r) => r.item_kind === "scholarship")?.item_id as string;
  const name = plan.records.find((r) => r.id === id)?.name as string;
  const count = async () => (await rows("reminders")).filter((r) => r.item_id === id).length;
  const before = await count();
  await tap(await openReady(page, `/plan/${student}`, "Add to calendar"));
  const box = page.locator("#calendar-panel").getByRole("checkbox", { name });
  await box.uncheck();
  await expect.poll(count, { timeout: 20_000 }).toBe(0);
  expect((await rows("reminders")).length).toBeGreaterThan(0); // the others stay
  await box.check();
  await expect.poll(count, { timeout: 20_000 }).toBe(before);
  await remindersMatchPlan();
});

test("the daily run: one email a student, never twice, and a failed one is tried again", async () => {
  const at = { db: own(), serverKey };
  const { saved } = await reminderState();
  const today = (saved.map((r) => r.send_on as string).sort() as string[])[0]; // the first day something is due
  const sent: Parameters<RunDeps["send"]>[0][] = [];
  const run = (send: RunDeps["send"]) => {
    const pages = (async function* () {
      yield [{ id: student, email: EMAIL }];
    })();
    return sendReminders(at, pages, { today, siteUrl: "https://ufuqly.example", stopKey: serverKey, send });
  };
  const unsent = async () => (await rows("reminders")).filter((r) => !r.sent && (r.send_on as string) <= today).length;

  const due = await unsent();
  expect(due).toBeGreaterThan(0);
  expect(await run(async () => Promise.reject(new Error("brevo 500")))).toEqual({ students: 1, sent: 0, failed: 1 });
  expect(await unsent()).toBe(due); // given back

  // Vercel can start the same run twice
  const both = await Promise.all([run(async (email) => void sent.push(email)), run(async (email) => void sent.push(email))]);
  expect(both.map((r) => r.sent).sort()).toEqual([0, 1]);
  expect(await run(async (email) => void sent.push(email))).toEqual({ students: 1, sent: 0, failed: 0 });
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(EMAIL);
  expect(sent[0].html).toContain(`https://ufuqly.example/plan/${student}`);
  expect(sent[0].html).toContain(`https://ufuqly.example/settings?stop=${student}.`);
  expect(await unsent()).toBe(0);
});

test("the cron route refuses a missing or wrong secret", async ({ request }) => {
  for (const authorization of [undefined, "Bearer", "Bearer wrong", "Bearer undefined", "wrong"]) {
    const response = await request.get("/api/cron/reminders", { headers: authorization ? { authorization } : {} });
    expect(response.status(), authorization).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  }
});

test("the email's stop link works on any device, and only after a tap", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(`/settings?stop=${student}.${"0".repeat(64)}`);
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();

  const button = await openReady(page, `/settings?stop=${stopToken(student, serverKey)}`, "Stop the emails");
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true }); // opening it changed nothing
  await button.tap();
  await expect(page.getByRole("heading", { name: "The emails are stopped" })).toBeVisible();
  await context.close();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });
  expect((await rows("reminders")).filter((r) => !r.sent)).toEqual([]);
});

test("settings: reminders turn off, and the email address goes with them", async ({ page }) => {
  await turnOn(page);
  const button = await openReady(page, "/settings", "Turn off reminders");
  await expect(launcher(page)).toHaveCount(0);
  await fitsPhone(page);
  await button.tap();
  await expect(page.getByText("Reminders are off. You can turn them on from your plan.")).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });
  expect((await rows("reminders")).filter((r) => !r.sent)).toEqual([]);
});

test("delete my data removes the profile, the plan and the reminders", async ({ page }) => {
  await turnOn(page);
  for (const table of ["profiles", "plans", "reminders", "gradbuddy_cache"] as const) expect((await rows(table)).length, table).toBeGreaterThan(0);
  await (await openReady(page, "/settings", "Delete my data")).tap();
  await page.getByRole("button", { name: "Keep my data" }).tap(); // the first tap only asks
  expect(await rows("profiles")).toHaveLength(1);
  await page.getByRole("button", { name: "Delete my data" }).tap();
  await page.getByRole("button", { name: "Yes, delete everything" }).tap();
  await expect(page.getByRole("heading", { name: "Your data is deleted" })).toBeVisible();
  // the same token could read them all a moment ago
  for (const table of ["profiles", "plans", "reminders", "gradbuddy_cache"] as const) expect(await rows(table), table).toEqual([]);
  await page.goto(`/plan/${student}`);
  await expect(page.getByRole("heading", { name: "This plan isn't on this device" })).toBeVisible();
});
