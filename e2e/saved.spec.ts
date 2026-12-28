// Saving a scholarship and a competition, at 390px, with the real plan and records. Nothing here calls Gemini.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { facts, fakeTurns, makePlan, textBox } from "./chat";
import { fitsPhone, main, ownDb, tap } from "./page";

process.loadEnvFile(".env.local");
const t = messages.save;
const saveButton = (page: Page) => main(page).getByRole("button", { name: /^Saved?:? / }).first();

test.describe("a student's own scholarship", () => {
  test.describe.configure({ mode: "default" }); // one student, so one test at a time
  let made: Awaited<ReturnType<typeof makePlan>>;
  let items: { id: string }[];
  const own = () => ownDb(made.state);
  const student = () => made.path.split("/").at(-1) as string;
  /** The first scholarship with a date of its own, saved or not. */
  let id = "";
  const save = async (on: boolean) => expect((await own().rpc("set_saved", { p_type: "scholarship", p_id: id, p_on: on })).error).toBeNull();

  test.beforeAll(async ({ browser }) => {
    made = await makePlan(browser, facts);
    items = (await own().from("plans").select("items").eq("profile_id", student()).single()).data!.items;
    const page = await browser.newPage({ storageState: made.state });
    await page.goto(made.path);
    id = (await main(page).locator('[data-lane=now] a[href^="/s/"]').first().getAttribute("href"))!.match(/[0-9a-f-]{36}/)![0];
    await page.close();
  });
  test.afterAll(async () => {
    if (made) expect((await own().from("profiles").delete().eq("id", student())).error).toBeNull();
  });
  test.beforeEach(async ({ context }) => {
    await context.addCookies(made.state.cookies);
  });

  test("saved from its page, still there after a reload, and back with Undo when it has left the plan", async ({ page }) => {
    await save(false);
    await page.goto(`/s/${id}`);
    await expect(saveButton(page)).toHaveText(t.save);
    await tap(saveButton(page));
    await expect(saveButton(page)).toHaveText(t.saved);
    await expect(main(page).getByRole("link", { name: t.see })).toHaveAttribute("href", "/saved");
    try {
      expect((await own().from("plans").update({ items: items.filter((i) => i.id !== id) }).eq("profile_id", student())).error).toBeNull();
      await page.reload();
      await expect(main(page).getByText(messages.scholarship.outside)).toBeVisible();
      await tap(saveButton(page));
      await expect(main(page).getByText(t.removed)).toBeVisible();
      await tap(main(page).getByRole("button", { name: t.undo }));
      await expect(saveButton(page)).toHaveText(t.saved);
    } finally {
      await own().from("plans").update({ items }).eq("profile_id", student());
    }
  });

  test("the saved page: its row and its dates go at once, and Undo brings them back", async ({ page }) => {
    await save(true);
    await page.goto("/saved");
    const list = main(page).getByRole("region", { name: messages.saved.scholarships });
    const name = await list.getByRole("heading", { level: 3 }).first().innerText();
    const dates = main(page).getByRole("region", { name: messages.saved.timetable, exact: true }).getByRole("link").filter({ hasText: name });
    await expect(list.getByRole("link", { name })).toHaveAttribute("href", `/s/${id}`);
    await expect(dates.first()).toBeVisible();
    await fitsPhone(page);
    await tap(list.getByRole("button", { name: t.removeName(name) }));
    await expect(list.getByText(t.removed)).toBeVisible();
    await expect(dates).toHaveCount(0);
    await tap(list.getByRole("button", { name: t.undo }));
    await expect(dates.first()).toBeVisible();
  });

  test("everything saved goes into one calendar file and one PDF, and a PDF that fails says so", async ({ page }) => {
    await save(true);
    await page.goto("/saved");
    await tap(main(page).getByRole("button", { name: messages.saved.calendar.button }));
    const [ics] = await Promise.all([page.waitForEvent("download"), tap(page.locator("#calendar-panel").getByRole("button", { name: /^Add \d/ }))]);
    expect(ics.suggestedFilename()).toBe(messages.saved.calendar.file);
    const events = readFileSync(await ics.path(), "utf8");
    for (const uid of [`UID:scholarship-${id}@ufuqly`, "UID:result@ufuqly"]) expect(events).toContain(uid); // the ids the plan's own file has

    const pdf = main(page).getByRole("button", { name: messages.saved.pdf.button });
    await page.route("**/fonts/*", (route) => route.abort()); // its font only comes when it is asked for
    await tap(pdf);
    await expect(main(page).getByText(messages.saved.pdf.failed)).toBeVisible({ timeout: 20_000 });
    await page.unroute("**/fonts/*");
    const [planner] = await Promise.all([page.waitForEvent("download"), tap(pdf)]);
    expect(planner.suggestedFilename()).toBe(messages.saved.pdf.file);
    expect(readFileSync(await planner.path()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

test("a visitor without a plan saves a competition, finds it on the saved page, and deletes everything", async ({ page }) => {
  await page.goto("/compete");
  const accounts = async () => (await page.context().cookies()).filter((c) => c.name.startsWith("sb-")).length;
  await expect(saveButton(page)).toHaveText(t.save, { timeout: 20_000 });
  expect(await accounts()).toBe(0); // looking makes no account
  // Safari deletes a cookie written by a script after 7 days, so the server writes the session's cookie too
  const kept = page.waitForResponse(async (r) => /^sb-[^=]+=[^;]+;.*Max-Age=34560000/m.test((await r.headerValues("set-cookie")).join("\n")));
  await tap(saveButton(page));
  await expect(saveButton(page)).toHaveText(t.saved);
  await expect.poll(accounts).toBeGreaterThan(0); // the button says Saved before the answer is back
  await kept;

  const heading = main(page).getByRole("article").first().getByRole("heading");
  const name = await heading.innerText();
  await page.goto((await heading.getByRole("link").getAttribute("href"))!);
  await expect(main(page).getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(saveButton(page)).toHaveText(t.saved);
  await fitsPhone(page);
  await page.goto("/saved");
  await expect(main(page).getByRole("region", { name: messages.saved.competitions }).getByRole("link", { name })).toBeVisible();

  await page.goto("/settings");
  await tap(main(page).getByRole("button", { name: messages.settings.data.button }));
  await tap(main(page).getByRole("button", { name: messages.settings.data.confirm }));
  await expect(page.getByRole("heading", { name: messages.settings.data.done })).toBeVisible();
});

test("a failed request while the plan is made again never swaps the student's account for an empty one", async ({ browser }) => {
  const made = await makePlan(browser, facts);
  const context = await browser.newContext({ storageState: made.state });
  try {
    const page = await context.newPage();
    const account = async () => (await context.cookies()).filter((c) => c.name.startsWith("sb-")).map((c) => c.value);
    const before = await account();
    await fakeTurns(page, { state: { v: 1, facts, turns: 9, sideRun: 0, focus: null, history: [] }, reply: "", question: null, complete: true });
    await page.route("**/auth/v1/user", (route) => route.abort());
    await page.goto("/start");
    await textBox(page).fill("hello");
    await page.keyboard.press("Enter");
    await expect(page.getByText(messages.chat.window.saveError)).toBeVisible();
    expect(await account()).toEqual(before);
    await page.goto("/plan");
    await expect(page).toHaveURL(made.path);
  } finally {
    await ownDb(made.state).rpc("delete_my_data");
    await context.close();
  }
});

test("a visitor who saw the competitions before making a plan finds the ones that fit first afterwards", async ({ page, context }) => {
  const t = messages.compete;
  const mine = main(page).getByRole("heading", { name: t.groups.you });
  await fakeTurns(page, { state: { v: 1, facts, turns: 9, sideRun: 0, focus: null, history: [] }, reply: "", question: null, complete: true });
  try {
    await page.goto("/compete");
    await expect(main(page).getByRole("article").first()).toBeVisible();
    await expect(mine).toHaveCount(0);
    await tap(main(page).getByRole("link", { name: t.addDetails }));
    await textBox(page).fill("hello");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/plan\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.locator('a[href="/compete"]').filter({ visible: true }).first().click();
    await page.waitForURL("**/compete");
    await expect(mine).toBeVisible();
    await expect(main(page).getByRole("button", { name: t.className(12), exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally {
    await ownDb(await context.storageState()).rpc("delete_my_data");
  }
});

test("a save that fails changes back and says so; an unknown competition says so too", async ({ page }) => {
  await page.goto("/compete");
  await expect(saveButton(page)).toHaveText(t.save, { timeout: 20_000 });
  await page.route("**/compete", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await tap(saveButton(page));
  await expect(main(page).getByText(t.failed)).toBeVisible();
  await expect(saveButton(page)).toHaveText(t.save);
  await page.goto("/c/00000000-0000-4000-8000-000000000000");
  await expect(main(page).getByRole("heading", { name: messages.competition.missing })).toBeVisible();
});
