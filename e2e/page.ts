// Shared by the browser tests: what is on the screen, taps that count, and a phone's limits.
import { createServerClient } from "@supabase/ssr";
import { expect, type BrowserContext, type Locator, type Page } from "@playwright/test";

/** The page on the screen: Next keeps the ones before it in the document, hidden. */
export const main = (page: Page) => page.locator("main").filter({ visible: true });

/** Waits until React has taken over, so a tap counts. */
export const ready = (target: Locator) =>
  expect.poll(() => target.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 20_000 }).toBe(true);

/** In the middle of the screen, so the chat's button isn't over it. */
export async function tap(target: Locator) {
  await ready(target);
  await target.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await target.tap();
}

/** Nothing runs off the side of the phone, and everything is big enough to tap. A name that opens its whole card doesn't count. */
export async function fitsPhone(page: Page, within = "main") {
  const wrong = await page.evaluate((root) => {
    const targets = ["button", "a:not(h3 a)", "input:not([type=checkbox], [type=file])", "label:has([type=checkbox])", "select", "textarea", "summary"];
    const small = [...document.querySelectorAll(targets.map((target) => `:is(${root}) ${target}`).join())].filter((el) => {
      const { width, height } = el.getBoundingClientRect();
      return width > 1 && height > 1 && Math.round(height) < 44 && el.checkVisibility({ visibilityProperty: true });
    });
    return [...(document.documentElement.scrollWidth > innerWidth ? ["the page is wider than the screen"] : []), ...small.map((el) => el.outerHTML.slice(0, 140))];
  }, within);
  expect(wrong, page.url()).toEqual([]);
}

/** A student's own database client: their rows only (RLS). */
export const ownDb = (state: Awaited<ReturnType<BrowserContext["storageState"]>>) =>
  createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, { cookies: { getAll: () => state.cookies, setAll: () => {} } });
