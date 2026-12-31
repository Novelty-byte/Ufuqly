// The US path, reminders and settings, at 390px. One student is signed in and saved once, without Gemini. GradBuddy's
// recorded answers are put in that student's own cache, and a visitor's were saved when the site was built, so nothing
// here calls GradBuddy. The daily run gets a fake sender, so nothing is emailed.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { MAIL_PORT } from "../playwright.config";
import { addDays, karachiToday } from "../src/core/dates";
import { collegeSchema, matchMajor, toCost, usd, type CollegeCost } from "../src/core/gradbuddy";
import { planDeadlines, reminderChanges, type SavedReminder } from "../src/core/reminders";
import type { FieldKey } from "../src/core/requirements";
import { answerKey, gradbuddyEnv } from "../src/lib/gradbuddy/service";
import { loadPlan, loadProfile, planCompetitions } from "../src/lib/plan/data";
import { confirmToken, sendReminders, stopToken, type RunDeps } from "../src/lib/reminders/run";
import { messages } from "../src/messages/en";
import { chips, facts, launcher, makePlan } from "./chat";
import { fitsPhone, main, ownDb, tap } from "./page";

process.loadEnvFile(".env.local");
const serverKey = process.env.SERVER_RECORDS_KEY as string;

// example.com is reserved for tests: no person has this address.
const EMAIL = "ufuqly-test@example.com";
const FIELDS: FieldKey[] = ["computer_science"];
const recorded = (name: string) => JSON.parse(readFileSync(`src/core/gradbuddy/recorded/${name}.json`, "utf8"));
const amherst = collegeSchema.parse(recorded("college-164465"));
const cost = (answer: string): CollegeCost => toCost(recorded(answer), amherst.name, matchMajor(amherst.majors, FIELDS));

let made: Awaited<ReturnType<typeof makePlan>>;
const student = () => made.path.split("/").at(-1) as string;
const own = () => ownDb(made.state);

async function rows(table: "profiles" | "plans" | "reminders" | "gradbuddy_cache") {
  const { data, error } = await own().from(table).select("*").eq(table === "profiles" ? "id" : "profile_id", student());
  expect(error, table).toBeNull();
  return data as Record<string, unknown>[];
}

/** What the plan says today, and the changes its saved reminders would still need. */
async function reminderState() {
  const db = own();
  const at = { db, serverKey };
  const [profile, plan, competitions, saved] = await Promise.all([loadProfile(db, student()), loadPlan(at, student()), planCompetitions(at), rows("reminders")]);
  if (!profile || !plan) throw new Error("no plan");
  const today = karachiToday();
  return { plan, today, saved, changes: reminderChanges(saved as unknown as SavedReminder[], planDeadlines(plan, competitions, profile, today, messages), today) };
}

/** The rows are written after the reply, so the student never waits for them. */
const remindersMatchPlan = () => expect.poll(async () => (await reminderState()).changes, { timeout: 40_000 }).toEqual({ add: [], remove: [] });

/** A US college in the student's plan. */
async function college() {
  const { plan } = await reminderState();
  return plan.records.find((r) => r.college_unitid)?.college_unitid as string;
}

async function seedCost(unitid: string, campusJob: boolean, body: CollegeCost) {
  const request_hash = answerKey({ unitid, fields: FIELDS, campusJob }, gradbuddyEnv().partner);
  const row = { profile_id: student(), college_unitid: unitid, request_hash, response: body, fetched_at: new Date().toISOString() };
  expect((await own().from("gradbuddy_cache").upsert(row, { onConflict: "profile_id,request_hash" })).error).toBeNull();
}

const remindersOff = async () => expect((await own().from("profiles").update({ email: null, email_opt_in: false }).eq("id", student())).error).toBeNull();
const linkFor = (email: string, days = 3) => `/settings?confirm=${confirmToken(student(), email, addDays(karachiToday(), days), serverKey)}`;

/** Reminders on for this address, whatever the test before left. */
async function turnOn(page: Page) {
  await remindersOff();
  await page.goto(linkFor(EMAIL));
  await tap(page.getByRole("button", { name: "Turn on reminders" }));
  await expect(page.getByRole("heading", { name: "Your reminders are on" })).toBeVisible({ timeout: 15_000 });
  await page.goto(made.path);
  await expect(page.getByText("Reminders are on for u•••@example.com")).toBeVisible({ timeout: 15_000 });
  await remindersMatchPlan();
}

test.describe.configure({ mode: "default" }); // one student, so one test at a time

test.beforeAll(async ({ browser }) => {
  made = await makePlan(browser, { ...facts, group: "pre_engineering", fields: FIELDS });
});
test.afterAll(async () => {
  if (made) expect((await own().from("profiles").delete().eq("id", student())).error).toBeNull();
});
test.beforeEach(async ({ context }) => {
  await context.addCookies(made.state.cookies);
});

test("a US college: the gap by year, the ways to close it but no private loan, and the link to GradBuddy", async ({ page }) => {
  const unitid = await college();
  const years = cost("plan-years");
  if (years.gap?.kind !== "years") throw new Error("not a yearly gap");
  await seedCost(unitid, false, years);
  await page.goto(`/us/${unitid}`);
  const gap = main(page).locator("[data-gap=years]");
  await expect(gap).toContainText(usd(years.gap.total), { timeout: 20_000 });
  for (const year of years.gap.years) await expect(gap).toContainText(`Year ${year.year}${usd(year.amount)}`);
  const given = recorded("plan-years").explanation.fixes as { key: string; title: string }[];
  expect(given.some((fix) => fix.key === "private")).toBe(true);
  for (const fix of given) await expect(main(page).getByRole("heading", { name: fix.title, exact: true })).toHaveCount(fix.key === "private" ? 0 : 1);
  await expect(main(page).getByRole("link", { name: "See the full plan on GradBuddy" })).toHaveAttribute("href", years.link.url);
  await expect(main(page).getByText(usd(years.pay?.amount as number), { exact: true })).toBeVisible();
  await fitsPhone(page);
});

test("a campus job makes the gap smaller, and a second tap goes back", async ({ page }) => {
  const unitid = await college();
  const [before, after] = [cost("plan-years"), cost("plan-years-campus-job")];
  if (before.gap?.kind !== "years" || after.gap?.kind !== "years") throw new Error("not a yearly gap");
  await seedCost(unitid, false, before);
  await seedCost(unitid, true, after);
  await page.goto(`/us/${unitid}`);
  const gap = main(page).locator("[data-gap]");
  await expect(gap).toContainText(usd(before.gap.total), { timeout: 20_000 });
  const button = main(page).getByRole("button", { name: "If you work on campus" });
  await tap(button);
  await expect(gap).toContainText(usd(after.gap.total));
  await expect(main(page).getByText(`The gap becomes ${usd(after.gap.total)}, which is ${usd(before.gap.total - after.gap.total)} less.`)).toBeVisible();
  await tap(button);
  await expect(gap).toContainText(usd(before.gap.total));
});

test("a monthly gap shows the budget against what the loans need", async ({ page }) => {
  const unitid = await college();
  const monthly = cost("plan-monthly");
  if (monthly.gap?.kind !== "monthly") throw new Error("not a monthly gap");
  await seedCost(unitid, false, monthly);
  await page.goto(`/us/${unitid}`);
  const gap = main(page).locator("[data-gap=monthly]");
  await expect(gap).toBeVisible({ timeout: 20_000 });
  for (const part of ["Short each month after you graduate", usd(monthly.gap.gap), `You could pay${usd(monthly.gap.budget)}`, `The loans need${usd(monthly.gap.need)}`]) await expect(gap).toContainText(part);
});

test("the list of US colleges has the student's own first", async ({ page }) => {
  const { plan } = await reminderState();
  const mine = plan.items.flatMap((i) => plan.records.find((r) => r.id === i.id)?.college_unitid ?? []).sort();
  expect(mine.length).toBeGreaterThan(0);
  await page.goto("/us");
  await expect(main(page).getByRole("heading", { name: messages.us.index.own })).toBeVisible();
  const links = await main(page).locator("ul").first().getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href")?.split("/").at(-1)));
  expect(links.sort()).toEqual(mine);
});

test("a student who didn't choose the US sees only the chosen country, and no US college on the list or by its address", async ({ browser }) => {
  const unitid = await college();
  const australia = await makePlan(browser, { ...facts, countries: ["AU"] });
  const context = await browser.newContext({ storageState: australia.state });
  try {
    const page = await context.newPage();
    await page.goto(australia.path);
    const cards = await main(page).getByRole("article").allInnerTexts();
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(card).toContain("Australia");
    for (const path of ["/us", `/us/${unitid}`]) {
      await page.goto(path);
      await expect(main(page).getByText(messages.us.index.notChosen), path).toBeVisible();
      await expect(main(page).locator('a[href^="/us/"], [data-gap]'), path).toHaveCount(0);
    }
  } finally {
    await ownDb(australia.state).from("profiles").delete().eq("id", australia.path.split("/").at(-1) as string);
    await context.close();
  }
});

test("a visitor sees every US college with its cost in the first HTML, and one college for an example subject", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const html = await (await context.request.get("/us")).text();
  const colleges = [...new Set(html.match(/\/us\/\d+/g))];
  expect(colleges.length).toBeGreaterThan(10);
  expect(html.match(/\$\d{2,3},\d{3}/g)?.length).toBeGreaterThan(20); // a year and first-year pay

  const page = await context.newPage();
  await page.goto(colleges[0]);
  await expect(main(page).locator("[data-gap]")).toBeVisible({ timeout: 20_000 });
  await expect(main(page).getByText(/ is just an example\. /)).toBeVisible();
  await expect(main(page).getByRole("link", { name: messages.shared.start })).toHaveAttribute("href", "/start");
  await fitsPhone(page);
  expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);

  // GradBuddy is only ever asked about the colleges in our records
  const ask = async (unitid: string) => (await context.request.post("/api/gradbuddy", { data: { unitid } })).status();
  expect(await Promise.all(["100000", "x", colleges[0].split("/").at(-1) as string].map(ask))).toEqual([404, 400, 200]);
  await context.close();
});

test("reminders: a wrong address is refused; a right one gets every open deadline, and never a deadline that varies", async ({ page }) => {
  await page.goto(made.path);
  await tap(page.getByRole("button", { name: "Email me reminders" }));
  await page.getByLabel("Your email address").fill("not an email");
  await tap(page.getByRole("button", { name: "Turn on reminders" }));
  await expect(page.getByText("That email address doesn't look right. Check it and try again.")).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });

  await turnOn(page);
  const { plan, today, saved } = await reminderState();
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true });
  expect(saved.length).toBeGreaterThan(0);
  const never = plan.records.filter((r) => r.deadline_varies || (r.deadline !== null && r.deadline < today)).map((r) => r.id);
  expect(plan.records.some((r) => r.deadline_varies)).toBe(true);
  expect(saved.filter((r) => never.includes(r.item_id as string))).toEqual([]);
});

test("reminders start only after a tap on the link sent to that address, on any device", async ({ page, browser }) => {
  test.skip(!!process.env.E2E_URL, "a deployed site would really send it");
  await remindersOff();
  const mails: { to: { email: string }[]; htmlContent: string }[] = [];
  const brevo = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    mails.push(JSON.parse(body));
    response.writeHead(201, { "content-type": "application/json" }).end('{"messageId":"1"}');
  });
  await new Promise<void>((ready) => brevo.listen(MAIL_PORT, "127.0.0.1", ready));
  try {
    await page.goto(made.path);
    await tap(page.getByRole("button", { name: "Email me reminders" }));
    await page.getByLabel("Your email address").fill(EMAIL);
    await tap(page.getByRole("button", { name: "Turn on reminders" }));
    await expect(page.getByText(`We sent a link to ${EMAIL}.`)).toBeVisible({ timeout: 15_000 });
    await fitsPhone(page);
  } finally {
    brevo.close();
  }
  expect(mails.map((m) => m.to)).toEqual([[{ email: EMAIL }]]);
  const link = new URL(/href="([^"]+confirm=[^"]+)"/.exec(mails[0].htmlContent)![1]);
  const off = { email: null, email_opt_in: false };
  expect((await rows("profiles"))[0]).toMatchObject(off);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const other = await context.newPage();
  for (const wrong of [linkFor(EMAIL, -1), `${link.pathname}${link.search.slice(0, -4)}0000`]) {
    await other.goto(wrong);
    await expect(other.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
  }
  await other.goto(link.pathname + link.search);
  await expect(other.getByText(EMAIL)).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject(off); // opening it changed nothing
  await tap(other.getByRole("button", { name: "Turn on reminders" }));
  await expect(other.getByRole("heading", { name: "Your reminders are on" })).toBeVisible({ timeout: 15_000 });
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true });

  // an older link, sent to a mistyped address, can't take them over
  await other.goto(linkFor("someone-else@example.com"));
  await tap(other.getByRole("button", { name: "Turn on reminders" }));
  await expect(other.getByRole("alert").filter({ hasText: "reminders already go to another address" })).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL });
  await context.close();
});

test("a new plan and a calendar choice change the reminders with them", async ({ page }) => {
  await turnOn(page);
  const scholarships = (await rows("reminders")).filter((r) => r.item_kind === "scholarship");
  const id = scholarships[0].item_id as string;
  const count = async () => (await rows("reminders")).filter((r) => r.item_id === id).length;
  const before = await count();
  const name = (await reminderState()).plan.records.find((r) => r.id === id)?.name as string;
  await tap(page.getByRole("button", { name: "Add to calendar" }));
  const box = page.locator("#calendar-panel").getByRole("checkbox", { name });
  await box.uncheck();
  await expect.poll(count, { timeout: 20_000 }).toBe(0);
  await box.check();
  await expect.poll(count, { timeout: 20_000 }).toBe(before);

  // the same student confirms the same details in the plan's chat: the opt-in stays, and the plan writes its own rows
  expect((await own().from("reminders").delete().eq("item_id", id)).error).toBeNull();
  await page.goto(made.path);
  await tap(launcher(page));
  await chips(page).getByRole("button", { name: "Change my details" }).tap();
  await page.getByRole("button", { name: "Looks right" }).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed", { timeout: 30_000 });
  await remindersMatchPlan();
  expect(await count()).toBe(before);
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true });
});

test("a student's own session can't write an address: only the emailed link does", async () => {
  const before = (await rows("profiles"))[0];
  const { error } = await own().from("profiles").update({ email: "someone-else@example.com", email_opt_in: true }).eq("id", student());
  expect(error?.code).toBe("42501");
  expect((await rows("profiles"))[0]).toEqual(before);
});

test("the daily run: one email a student, never twice, and a failed one is tried again", async ({ page }) => {
  await turnOn(page);
  const at = { db: own(), serverKey };
  const today = ((await rows("reminders")).map((r) => r.send_on as string).sort() as string[])[0]; // the first day something is due
  const sent: Parameters<RunDeps["send"]>[0][] = [];
  const run = (send: RunDeps["send"]) => {
    const pages = (async function* () {
      yield [{ id: student(), email: EMAIL }];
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
  expect(sent[0].html).toContain(`https://ufuqly.example/plan/${student()}`);
  expect(sent[0].html).toContain(`https://ufuqly.example/settings?stop=${student()}.`);
});

test("the cron route refuses a missing or wrong secret", async ({ request }) => {
  for (const authorization of [undefined, "Bearer", "Bearer wrong", "Bearer undefined", "wrong"]) {
    const response = await request.get("/api/cron/reminders", { headers: authorization ? { authorization } : {} });
    expect(response.status(), authorization).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  }
});

test("the email's stop link works on any device, and only after a tap", async ({ page, browser }) => {
  await turnOn(page);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const other = await context.newPage();
  await other.goto(`/settings?stop=${student()}.${"0".repeat(64)}`);
  await expect(other.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();

  await other.goto(`/settings?stop=${stopToken(student(), serverKey)}`);
  const button = other.getByRole("button", { name: "Stop the emails" });
  await expect(button).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: EMAIL, email_opt_in: true }); // opening it changed nothing
  await tap(button);
  await expect(other.getByRole("heading", { name: "The emails are stopped" })).toBeVisible();
  await context.close();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });
  expect((await rows("reminders")).filter((r) => !r.sent)).toEqual([]);
});

// The last one: it ends with nothing left of the student.
test("settings: reminders turn off with their address, and delete my data removes everything", async ({ page }) => {
  await turnOn(page);
  await seedCost(await college(), false, cost("plan-years"));
  await page.goto("/settings");
  await fitsPhone(page);
  await tap(page.getByRole("button", { name: "Turn off reminders" }));
  await expect(page.getByText("Reminders are off. You can turn them on from your plan.")).toBeVisible();
  expect((await rows("profiles"))[0]).toMatchObject({ email: null, email_opt_in: false });
  expect((await rows("reminders")).filter((r) => !r.sent)).toEqual([]);

  await turnOn(page);
  const tables = ["profiles", "plans", "reminders", "gradbuddy_cache"] as const;
  for (const table of tables) expect((await rows(table)).length, table).toBeGreaterThan(0);
  await page.goto("/settings");
  await tap(page.getByRole("button", { name: "Delete my data" })); // the first tap only asks
  await page.getByRole("button", { name: "Yes, delete everything" }).tap();
  await expect(page.getByRole("heading", { name: "Your data is deleted" })).toBeVisible();
  // the same token could read them all a moment ago
  for (const table of tables) expect(await rows(table), table).toEqual([]);
  await page.goto(made.path);
  await expect(main(page).getByRole("heading", { name: messages.plan.missing })).toBeVisible();
});
