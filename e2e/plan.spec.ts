// The plan page, a scholarship's page, the shared link and the plan's own chat, at 390px. One student is signed in and
// saved once, without Gemini; the plan is built by the real route from the real records. Every test leaves that student
// as it found them, so one that fails doesn't stop the others.
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { addDays, karachiToday } from "../src/core/dates";
import { savePlan } from "../src/lib/plan/data";
import { messages } from "../src/messages/en";
import { chips, facts, launcher, makePlan, panel } from "./chat";
import { fitsPhone, main, ownDb, tap } from "./page";

process.loadEnvFile(".env.local");
let made: Awaited<ReturnType<typeof makePlan>>;
const studentId = () => made.path.split("/").at(-1) as string;
const own = () => ownDb(made.state);
const lane = (page: Page, name: string) => main(page).locator(`[data-lane=${name}]`);

test.describe.configure({ mode: "default" }); // one student, so one test at a time

test.beforeAll(async ({ browser }) => {
  made = await makePlan(browser, facts);
});
test.afterAll(async () => {
  if (made) expect((await own().from("profiles").delete().eq("id", studentId())).error).toBeNull();
});
test.beforeEach(async ({ context }) => {
  await context.addCookies(made.state.cookies);
});

test("the plan: the result on top, the lanes, and no date on a deadline that each university sets", async ({ page }) => {
  await page.goto(made.path);
  await expect(page.getByRole("heading", { name: "Your board result is expected around" })).toBeVisible();
  await expect(page.getByText(/^(High|Medium|Low) confidence$/)).toBeVisible();
  for (const name of ["Apply now", "After your result", "Next cycle", "Deadline set by each university"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  const varies = await lane(page, "varies").getByRole("article").allInnerTexts();
  expect(varies.length).toBeGreaterThan(0);
  for (const text of varies) {
    expect(text).toContain("Each university sets its own deadline. Check the one you apply to.");
    expect(text.replace(/Your result is expected around .*/, "")).not.toMatch(/days? left|\d{4}/);
  }
  const days = (await page.getByRole("region", { name: "Your next deadlines" }).getByText(/days? left|Closes today/).allInnerTexts()).map((text) => parseInt(text) || 0);
  expect(days.length).toBeGreaterThan(0);
  expect(days).toEqual(days.toSorted((a, b) => a - b));
  await fitsPhone(page);
});

test("a category opens on its own page with every scholarship in it, and keeps the filter", async ({ page }) => {
  await page.goto(made.path);
  const more = lane(page, "next").getByRole("link", { name: /^Next cycle: Show all \d+$/ });
  const all = Number((await more.innerText()).match(/\d+/)?.[0]);
  await tap(more);
  await page.waitForURL(`**${made.path}/next`);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(`Next cycle${all}`);
  await expect(main(page).getByRole("article")).toHaveCount(all);
  await fitsPhone(page);

  await page.goto(`${made.path}/next?free=1`);
  await expect(main(page).getByRole("button", { name: "No upfront cost" })).toHaveAttribute("aria-pressed", "true");
  expect(await main(page).getByRole("article").count()).toBeLessThan(all);
  await tap(main(page).getByRole("navigation", { name: "Parts of your plan" }).getByRole("link", { name: /^Apply now/ }));
  await page.waitForURL(new RegExp(`${made.path}/now`));
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(/^Apply now\d+$/);
});

test("a scholarship opens from the plan, with what it covers and its official page", async ({ page }) => {
  await page.goto(made.path);
  const link = lane(page, "now").getByRole("article").first().getByRole("heading").getByRole("link");
  const name = await link.innerText();
  await tap(link);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(name.replace(/\s+/g, " "));
  for (const part of ["What it covers", "Are you ready for it?", "Why it was picked"]) await expect(main(page).getByRole("heading", { name: part })).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Open the official page" })).toHaveAttribute("href", /^https?:\/\//);
  await fitsPhone(page);
});

test("nobody else can open the plan, its categories or its scholarships", async ({ browser }) => {
  const { data } = await own().from("plans").select("items").eq("profile_id", studentId()).single();
  const stranger = await browser.newContext();
  const page = await stranger.newPage();
  for (const [path, title] of [
    [made.path, messages.plan.missing],
    [`${made.path}/now`, messages.plan.missing],
    [`/s/${data?.items[0].id}`, messages.scholarship.missing],
  ]) {
    await page.goto(path);
    await expect(main(page).getByRole("heading", { level: 1 }), path).toHaveText(title);
    await expect(main(page).getByRole("article"), path).toHaveCount(0);
  }
  await stranger.close();
});

test("records and plans stay on the server: the public key alone gets nothing", async () => {
  const stranger = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, { auth: { persistSession: false } });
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

test("the calendar file has only what the student chose, and the choice is kept", async ({ page }) => {
  const t = messages.calendarPanel;
  const picker = page.locator("#calendar-panel");
  const box = (name: string) => picker.getByRole("checkbox", { name });
  // with computer science more competitions fit than the plan shows
  await own().from("profiles").update({ fields: ["computer_science"] }).eq("id", studentId());
  try {
    await page.goto(made.path);
    const varies = await lane(page, "varies").getByRole("heading", { level: 3 }).allInnerTexts();
    const [first, second] = await lane(page, "now").getByRole("heading", { level: 3 }).allInnerTexts();
    await tap(page.getByRole("button", { name: "Add to calendar" }));
    await expect(box(first)).toBeChecked();
    await box(second).uncheck();
    await picker.locator("summary").tap();
    const extra = picker.locator("details").getByRole("checkbox").first(); // a competition that the plan doesn't show
    await extra.check();
    const added = (await picker.locator("details li").first().innerText()).split("\n")[0];
    await fitsPhone(page, "#calendar-panel");
    const [file] = await Promise.all([page.waitForEvent("download"), picker.getByRole("button", { name: /^Add \d+ dates$/ }).tap()]);
    expect(file.suggestedFilename()).toBe("ufuqly-plan.ics");
    const ics = (await readFile(await file.path(), "utf8")).replace(/\r\n /g, "");
    const written = (name: string) => name.replace(/,/g, "\\,");
    for (const line of ["SUMMARY:Your board result is expected", `SUMMARY:Deadline: ${written(first)}`, `SUMMARY:Competition deadline: ${written(added)}`]) expect(ics).toContain(line);
    for (const name of [second, ...varies]) expect(ics).not.toContain(written(name));

    await expect(picker.getByRole("status")).toHaveText(t.saving.saved);
    await page.reload();
    await tap(page.getByRole("button", { name: "Add to calendar" }));
    await expect(box(first)).toBeChecked();
    await expect(box(second)).not.toBeChecked();
  } finally {
    await own().from("plans").update({ calendar_choices: {} }).eq("profile_id", studentId());
    await own().from("profiles").update({ fields: facts.fields }).eq("id", studentId());
  }
});

test("the to-do list: ticks are kept, also by a rebuilt plan, and a tick that can't be saved says so", async ({ page }) => {
  const t = messages.todo;
  const { data: plan } = await own().from("plans").select("items, result_estimate, confidence").eq("profile_id", studentId()).single();
  const list = page.locator("#todo");
  const count = list.getByRole("status");
  try {
    await page.goto(made.path);
    const link = lane(page, "now").getByRole("article").first().getByRole("link", { name: /^To-do list for/ });
    const total = Number(/of (\d+) done/.exec(await link.innerText())?.[1]);
    await tap(link);
    await expect(list.getByRole("heading", { name: t.title })).toBeInViewport();
    await expect(list.getByRole("checkbox")).toHaveCount(total);

    await page.route("**/s/*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    await list.getByRole("checkbox", { name: t.apply }).click();
    await expect(list.getByRole("alert")).toHaveText(t.failed);
    await expect(count).toHaveText(t.count(0, total));
    await page.unroute("**/s/*");

    // two quick ticks are both kept
    await list.getByRole("checkbox", { name: t.apply }).check();
    await list.getByRole("checkbox", { name: t.papers.title }).check();
    const saved = async () => (await own().from("plans").select("todo_done").eq("profile_id", studentId()).single()).data?.todo_done;
    await expect.poll(saved).toEqual({ [`apply:${new URL(page.url()).pathname.split("/").at(-1)}`]: true, papers: true });
    await savePlan(own(), studentId(), { items: plan?.items, result_estimate: plan?.result_estimate, confidence: plan?.confidence });
    await page.reload();
    await expect(count).toHaveText(t.count(2, total));
    // the attested papers are the same for every scholarship, so they count on the next card too
    await page.goto(made.path);
    await expect(link).toHaveText(t.link(2, total));
    await expect(lane(page, "now").getByRole("article").nth(1).getByRole("link", { name: /^To-do list for/ })).toHaveText(/1 of \d+ done/);
  } finally {
    await own().from("plans").update({ todo_done: {} }).eq("profile_id", studentId());
  }
});

test("papers ticked on one scholarship are ticked on the one that was open before it", async ({ page }) => {
  const papers = () => main(page).getByRole("checkbox", { name: messages.todo.papers.title });
  const open = async (card: number) => {
    await tap(lane(page, "now").getByRole("article").nth(card).getByRole("link", { name: /^To-do list for/ }));
    await page.waitForURL("**/s/*");
  };
  const toPlan = async () => {
    await tap(main(page).getByRole("link", { name: messages.scholarship.back }));
    await page.waitForURL(`**${made.path}`);
  };
  try {
    await page.goto(made.path);
    await open(0);
    await expect(papers()).not.toBeChecked();
    await toPlan();
    await open(1);
    await papers().check();
    await expect.poll(async () => (await own().from("plans").select("todo_done").eq("profile_id", studentId()).single()).data?.todo_done).toEqual({ papers: true });
    await toPlan();
    await open(0);
    await expect(papers()).toBeChecked();
  } finally {
    await own().from("plans").update({ todo_done: {} }).eq("profile_id", studentId());
  }
});

test("the WhatsApp link opens for anyone, and says nothing about the student", async ({ page, browser }) => {
  await own().from("plans").update({ todo_done: { papers: true } }).eq("profile_id", studentId());
  await page.goto(made.path);
  const whatsapp = new URL((await page.getByRole("link", { name: "Share on WhatsApp" }).getAttribute("href")) as string);
  expect(whatsapp.origin).toBe("https://wa.me");
  const share = whatsapp.searchParams.get("text")?.match(/https?:\S+\/share\/[0-9a-f]{64}$/)?.[0] as string;
  const anyone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const parent = await anyone.newPage();
  const body = await (await parent.goto(share))?.text();
  await expect(parent.getByText("Fully funded")).toBeVisible();
  await expect(parent.getByText(/^Board result expected around/)).toBeVisible();
  await expect(parent.getByRole("heading", { name: "Can apply now" })).toBeVisible();
  for (const secret of [studentId(), "FBISE", "88%", "pre_medical", "Pre-Medical", "class_12", "marks", "birth", "budget", "isPakistani", "email", "IELTS", '"score"', '"parts"', "todo_done", "To-do list:"]) {
    expect(body, secret).not.toContain(secret);
  }
  await fitsPhone(parent);
  await parent.goto(`${new URL(share).origin}/share/${"0".repeat(64)}`);
  await expect(parent.getByRole("heading", { name: "This link doesn't open a plan" })).toBeVisible();
  await anyone.close();
  await own().from("plans").update({ todo_done: {} }).eq("profile_id", studentId());
});

test("/compete puts what fits the student first, and asks for more without saying who they are", async ({ page }) => {
  const t = messages.compete;
  await page.goto("/compete");
  await expect(main(page).getByRole("heading", { name: t.groups.you })).toBeVisible();
  const cards = await main(page).locator("[data-group=you]").getByRole("article").allInnerTexts();
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) expect(card).toContain(t.card.fits(messages.chat.groups.pre_medical));
  await expect(main(page).getByRole("region", { name: t.nstc.title })).toHaveCount(0); // it takes Class 9 to 11
  const [next] = await Promise.all([page.waitForRequest(/\/api\/competitions/), tap(main(page).getByRole("button", { name: t.more }))]);
  expect(Object.fromEntries(new URL(next.url()).searchParams)).toEqual({ page: "1", class: "12", mine: "1" });
  await expect(main(page).getByRole("heading", { name: t.groups.more })).toBeVisible();
});

test("the Master's path: only Master's and Both records, in degree words", async ({ browser }) => {
  const degree = await makePlan(browser, {
    birthYear: 2004, stage: "bachelors", resultMonth: addDays(karachiToday(), 200).slice(0, 7), cgpa: 3.4,
    countries: ["GB", "TR", "EU"], fields: ["engineering"], budget: "1_to_5_lakh", english: { test: "ielts", score: 7 }, sat: null,
  });
  const id = degree.path.split("/").at(-1) as string;
  const context = await browser.newContext({ storageState: degree.state });
  try {
    const page = await context.newPage();
    await page.goto(degree.path);
    await expect(page.getByRole("heading", { name: messages.plan.degree.student })).toBeVisible();
    for (const word of ["IBCC", "board result", messages.plan.clock.past.label]) await expect(main(page)).not.toContainText(word);
    const server = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });
    const { data: plan } = await server.from("plans").select("items").eq("profile_id", id).single();
    const { data: records } = await server.from("scholarships").select("level").in("id", (plan?.items as { id: string }[]).map((i) => i.id));
    expect([...new Set(records?.map((r) => r.level))].sort()).toEqual(["both", "masters"]);
  } finally {
    await ownDb(degree.state).from("profiles").delete().eq("id", id);
    await context.close();
  }
});

// The last one: it changes what the student wants.
test("the plan's chat: a changed country is confirmed on a card, and the new plan has only that country", async ({ page }) => {
  await page.goto(made.path);
  await tap(launcher(page));
  await expect(panel(page)).toContainText("Ask me anything about your plan");
  await fitsPhone(page, "[data-phase]");
  await chips(page).getByRole("button", { name: "Change my details" }).tap();
  await page.getByRole("button", { name: /^Countries/ }).tap();
  await chips(page).getByRole("button", { name: "United States" }).tap();
  await chips(page).getByRole("button", { name: "Done" }).tap();
  await expect(page.getByRole("button", { name: /^Countries.*United States/ }).last()).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed", { timeout: 30_000 });
  await expect(async () => {
    const cards = await main(page).getByRole("article").allInnerTexts();
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(card).toContain("USA");
  }).toPass({ timeout: 15_000 });
  const { data } = await own().from("profiles").select("countries, marks_pct").eq("id", studentId()).single();
  expect(data).toEqual({ countries: ["USA"], marks_pct: 88 });
});
