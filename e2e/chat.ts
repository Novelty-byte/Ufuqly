// Shared steps for the chat tests.
import type { Page, Route } from "@playwright/test";

export const launcher = (page: Page) => page.getByRole("button", { name: "Chat with Ufuqly" });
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
