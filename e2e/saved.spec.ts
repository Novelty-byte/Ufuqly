// Saving a scholarship and a competition, at 390px, with the real plan and records. Nothing here calls Gemini.
import { readFileSync } from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { messages as urdu } from "../src/messages/ur-roman";
import { facts, makePlan } from "./chat";

process.loadEnvFile(".env.local");
const t = messages.save;
const main = (page: Page) => page.locator("main").filter({ visible: true });
const saveButton = (page: Page) => main(page).getByRole("button", { name: /^Saved?:? / }).first();
/** In the middle of the screen, so the chat launcher isn't over it, and once React has taken over. */
async function tap(target: ReturnType<Page["getByRole"]>) {
  await expect.poll(() => target.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 20_000 }).toBe(true);
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await target.tap();
}

async function fitsPhone(page: Page, links = "") {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await main(page).locator(`button:visible, a${links}:visible`).all()) expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
}

async function deleteAll(page: Page) {
  await page.goto("/settings");
  await tap(main(page).getByRole("button", { name: messages.settings.data.button }));
  await tap(main(page).getByRole("button", { name: messages.settings.data.confirm }));
  await expect(page.getByRole("heading", { name: messages.settings.data.done })).toBeVisible();
}

test("a scholarship from the plan: saved, still there after a reload, removed, and back with Undo", async ({ browser }) => {
  test.setTimeout(120_000); // a plan, nine pages and three files
  const made = await makePlan(browser, facts);
  const page = await (await browser.newContext({ storageState: made.state })).newPage();
  await page.goto(made.path);
  const path = (await main(page).locator('a[href^="/s/"]').first().getAttribute("href"))!.split("#")[0];
  await page.goto(path);
  await expect(saveButton(page)).toHaveText(t.save);
  await fitsPhone(page);

  await tap(saveButton(page));
  await expect(saveButton(page)).toHaveText(t.saved);
  await expect(main(page).getByRole("link", { name: t.see })).toHaveAttribute("href", "/saved");
  await page.reload();
  await expect(saveButton(page)).toHaveText(t.saved);

  // once their details changed and it left the plan, it still opens, and Undo still works
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookies: { getAll: () => made.state.cookies, setAll: () => {} } });
  const id = path.split("/").pop()!;
  const student = made.path.split("/").pop()!;
  const { data } = await db.from("plans").select("items").eq("profile_id", student).single();
  expect((await db.from("plans").update({ items: data!.items.filter((i: { id: string }) => i.id !== id) }).eq("profile_id", student)).error).toBeNull();
  await page.reload();
  await expect(main(page).getByText(messages.scholarship.outside)).toBeVisible();
  await expect(main(page).getByRole("heading", { name: messages.scholarship.why })).toHaveCount(0);
  await tap(saveButton(page));
  await expect(main(page).getByText(t.removed)).toBeVisible();
  await expect(saveButton(page)).toHaveText(t.save);
  await tap(main(page).getByRole("button", { name: t.undo }));
  await expect(saveButton(page)).toHaveText(t.saved);

  // the saved page: its row and its dates; removed, the dates go at once and the row waits for Undo
  const name = await main(page).getByRole("heading", { level: 1 }).innerText();
  await page.goto("/saved");
  const list = main(page).getByRole("region", { name: messages.saved.scholarships });
  const timetable = main(page).getByRole("region", { name: messages.saved.timetable, exact: true });
  await expect(list.getByRole("link", { name })).toHaveAttribute("href", path);
  await expect(timetable.getByRole("link").filter({ hasText: name }).first()).toBeVisible();
  await fitsPhone(page, ":not(h3 a)"); // a row's link covers the whole row
  await tap(list.getByRole("button", { name: t.removeName(name) }));
  await expect(list.getByText(t.removed)).toBeVisible();
  await expect(timetable.getByRole("link").filter({ hasText: name })).toHaveCount(0);
  await tap(list.getByRole("button", { name: t.undo }));
  await expect(timetable.getByRole("link").filter({ hasText: name }).first()).toBeVisible();

  // all of it into the calendar, after a look at what goes in, with the ids the plan's own file has
  await tap(main(page).getByRole("button", { name: messages.saved.calendar.button }));
  const panel = page.locator("#calendar-panel");
  const ticks = panel.getByRole("checkbox");
  for (const tick of await ticks.all()) await expect(tick).toBeChecked();
  await fitsPhone(page, ":not(h3 a)");
  const takeIcs = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), tap(panel.getByRole("button", { name: /^Add \d/ }))]);
    expect(file.suggestedFilename()).toBe(messages.saved.calendar.file);
    return readFileSync(await file.path(), "utf8");
  };
  const both = await takeIcs();
  expect(both).toContain(`UID:scholarship-${id}@ufuqly`);
  expect(both).toContain("UID:result@ufuqly");
  await panel.getByRole("checkbox").first().uncheck(); // the result date
  expect(await takeIcs()).not.toContain("UID:result@ufuqly");

  // the PDF: its font only comes when it is asked for, and without it the student is told and can try again
  const fonts: string[] = [];
  page.on("request", (request) => request.url().includes("/fonts/") && fonts.push(request.url()));
  const pdf = main(page).getByRole("button", { name: messages.saved.pdf.button });
  await page.route("**/fonts/*", (route) => route.abort());
  expect(fonts).toEqual([]);
  await tap(pdf);
  await expect(main(page).getByText(messages.saved.pdf.failed)).toBeVisible({ timeout: 20_000 });
  await page.unroute("**/fonts/*");
  const [planner] = await Promise.all([page.waitForEvent("download"), tap(pdf)]);
  expect(planner.suggestedFilename()).toBe(messages.saved.pdf.file);
  expect(readFileSync(await planner.path()).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(main(page).getByText(messages.saved.pdf.failed)).toHaveCount(0);

  // nobody else can open it by its address
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(path);
  await expect(stranger.getByRole("heading", { name: messages.scholarship.missing })).toBeVisible();
  await deleteAll(page);
});

test("a visitor without a plan saves a competition from its card, and finds it saved on its own page", async ({ page }) => {
  await page.goto("/compete");
  await expect(saveButton(page)).toHaveText(t.save, { timeout: 20_000 });
  const accounts = async () => (await page.context().cookies()).filter((c) => c.name.startsWith("sb-")).length;
  expect(await accounts()).toBe(0); // looking makes no account
  await fitsPhone(page);
  await tap(saveButton(page));
  await expect(saveButton(page)).toHaveText(t.saved);
  await expect(main(page).getByRole("link", { name: t.see })).toBeVisible();
  expect(await accounts()).toBeGreaterThan(0);

  const card = main(page).getByRole("article").first();
  const name = await card.getByRole("heading").innerText();
  await page.goto((await card.getByRole("heading").getByRole("link").getAttribute("href"))!);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(saveButton(page)).toHaveText(t.saved);
  await fitsPhone(page);

  await page.goto("/saved");
  await expect(main(page).getByRole("region", { name: messages.saved.competitions }).getByRole("link", { name })).toBeVisible();
  const remove = main(page).getByRole("button", { name: t.removeName(name) });
  await tap(remove);
  await expect(main(page).getByText(t.removed)).toBeVisible(); // also for the only saved item
  await tap(main(page).getByRole("button", { name: t.undo }));
  await expect(remove).toBeVisible();
  await page.goBack();

  await page.context().addCookies([{ name: "lang", value: "ur", url: page.url() }]);
  await page.reload();
  await expect(main(page).getByRole("button", { name: urdu.save.savedName(name) })).toHaveText(urdu.save.saved);
  await page.context().clearCookies({ name: "lang" });
  await deleteAll(page);
});

test("a save that fails changes back and says so; an unknown competition says so too", async ({ page }) => {
  await page.goto("/compete");
  await expect(saveButton(page)).toHaveText(t.save, { timeout: 20_000 });
  await page.route("**/compete", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await tap(saveButton(page));
  await expect(main(page).getByText(t.failed)).toBeVisible();
  await expect(saveButton(page)).toHaveText(t.save);
  await page.goto("/saved");
  await expect(main(page).getByText(messages.saved.empty)).toBeVisible();
  await page.goto("/c/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: messages.competition.missing })).toBeVisible();
});
