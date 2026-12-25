// Shared steps for the chat tests.
import type { Browser, Page, Route } from "@playwright/test";

/** The chat window's launcher, on the plan page. */
export const launcher = (page: Page) => page.getByRole("button", { name: "Chat with Ufuqly" });
/** The landing page's launcher, which leads to /start. It waits until the first screen is left. */
export const launchLink = (page: Page) => page.getByRole("link", { name: "Chat with Ufuqly" });
export const leaveFirstScreen = (page: Page) => page.locator("#dates").evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
export const panel = (page: Page) => page.getByRole("dialog", { name: "Chat with Ufuqly" });
/** The full chat page (/start). */
export const chatPage = (page: Page) => page.getByRole("region", { name: "Chat with Ufuqly" });
export const textBox = (page: Page) => page.getByRole("textbox", { name: "Type your message" });
export const phase = (page: Page) => page.locator("[data-phase]").getAttribute("data-phase");
export const chips = (page: Page) => page.locator("[data-question]");

const state = { v: 1, facts: {}, turns: 1, sideRun: 0, focus: null, history: [] };
const birthYear = { id: "birthYear", text: "What year were you born?", chips: [{ value: "2008", label: "2008" }], multi: false };

/** Answers turns without Gemini, for tests about the window itself. */
export async function fakeTurns(page: Page, reply: Record<string, unknown> | ((route: Route) => Promise<void>)) {
  await page.route("**/api/chat/turn", async (route) => {
    if (typeof reply === "function") return reply(route);
    await route.fulfill({ json: { state, reply: "Got it.", question: birthYear, message: "", records: [], complete: false, ...reply } });
  });
}

export const facts = {
  birthYear: 2008,
  board: "FBISE",
  group: "pre_medical",
  stage: "class_12",
  marks: { basis: "part1", pct: 88, grades: null, unknown: false },
  countries: ["GB", "TR", "EU"],
  fields: ["medicine"],
  budget: "1_to_5_lakh",
  english: { test: "ielts", score: 6.5 },
  sat: null,
};

/** Chats with scripted turns up to "Looks right"; the plan is then built by the real route from the real records. */
export async function makePlan(browser: Browser, answers: object) {
  const page = await (await browser.newContext()).newPage();
  let turn = 0;
  const summary = { id: "summary", text: "Here's what I have.", multi: false, chips: [{ value: "looks_right", label: "Looks right" }] };
  await fakeTurns(page, async (route) => {
    const complete = turn++ > 0;
    await route.fulfill({ json: { state: { v: 1, facts: answers, turns: 9, sideRun: 0, focus: null, history: [] }, reply: "", question: complete ? null : summary, records: [], complete } });
  });
  await page.goto("/start");
  await textBox(page).fill("hello");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.waitForURL(/\/plan\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const made = { path: new URL(page.url()).pathname, state: await page.context().storageState() };
  await page.context().close();
  return made;
}
