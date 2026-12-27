// The chat window on the plan page, on a laptop. One student is signed in and saved, without Gemini.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { chatPage, facts, fakeTurns, launcher, makePlan, textBox } from "./chat";
import { ownDb, ready } from "./page";

process.loadEnvFile(".env.local");
let made: Awaited<ReturnType<typeof makePlan>>;
const shell = (page: Page) => page.locator("[data-phase]");
async function openPlan(page: Page) {
  await page.goto(made.path);
  await ready(launcher(page));
}

test.describe.configure({ mode: "default" }); // one student, so one test at a time

test.beforeAll(async ({ browser }) => {
  made = await makePlan(browser, facts);
});
test.afterAll(async () => {
  if (made) expect((await ownDb(made.state).from("profiles").delete().eq("id", made.path.split("/").at(-1) as string)).error).toBeNull();
});
test.beforeEach(async ({ context }) => {
  await context.addCookies(made.state.cookies);
});

test("hovering only widens the launcher; a click opens the chat beside the plan, and its button closes it", async ({ page }) => {
  await openPlan(page);
  const width = async () => (await launcher(page).boundingBox())?.width ?? 0;
  const narrow = await width();
  await launcher(page).hover();
  await expect.poll(width).toBeGreaterThan(narrow * 1.5);
  await expect(shell(page)).toHaveAttribute("data-phase", "closed");
  await launcher(page).click();
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await expect(textBox(page)).toBeFocused();
  // the plan moves over, so the window covers none of it
  await expect(async () => {
    const [plan, chat] = [await page.locator("#page > main").boundingBox(), await shell(page).boundingBox()];
    expect(plan!.x + plan!.width).toBeLessThanOrEqual(chat!.x);
  }).toPass({ timeout: 10_000 });
  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(shell(page)).toHaveAttribute("data-phase", "closed");
  await expect(launcher(page)).toBeFocused();
});

test("from the keyboard, with reduced motion: Enter opens it, Esc closes it, and the conversation is kept", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fakeTurns(page, {});
  await openPlan(page);
  await launcher(page).press("Enter");
  await expect(textBox(page)).toBeFocused();
  await page.keyboard.type("I am in class 12");
  await page.keyboard.press("Enter");
  await expect(page.getByText("What year were you born?")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(shell(page)).toHaveAttribute("data-phase", "closed");
  await launcher(page).press("Enter");
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await expect(page.getByText("I am in class 12")).toBeVisible();
});

// Next keeps the last few pages in the document, hidden, so their styles must not reach the page on the screen.
test("the full chat page carries the conversation on, and the open chat left behind takes no room", async ({ page }) => {
  await fakeTurns(page, {});
  await openPlan(page);
  const room = () => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.body).getPropertyValue("--chat-room"))));
  const start = page.locator(".site-header:visible").getByRole("link", { name: messages.nav.start });
  await launcher(page).click();
  await textBox(page).fill("I am in class 12");
  await page.keyboard.press("Enter");
  await expect(page.getByText("What year were you born?")).toBeVisible();
  await expect.poll(room).toBeGreaterThan(0);
  await page.getByRole("link", { name: messages.chat.window.full }).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(chatPage(page).getByText("I am in class 12")).toBeVisible();
  await expect.poll(room).toBe(0);
  await expect(start).toBeHidden(); // it leads here

  await page.locator(".site-header:visible").getByRole("link", { name: messages.nav.compete }).click();
  await expect(page.getByRole("heading", { level: 1, name: messages.compete.title })).toBeVisible();
  await expect(start).toBeVisible();
  // the skip link leads to the page on the screen, not to a hidden one
  await page.locator(".skip-link:visible").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (document.querySelector(":target") as HTMLElement | null)?.checkVisibility())).toBe(true);
});
