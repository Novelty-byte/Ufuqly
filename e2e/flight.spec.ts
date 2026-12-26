// The flight between two pages, on a phone and on a laptop. Nothing here calls Gemini or signs anyone in.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { launchLink, leaveFirstScreen } from "./chat";

type Look = { path: string; flying: boolean; covered: boolean };
const flight = (page: Page) => page.locator(".flight");
const start = (page: Page) => page.locator(".hero").getByRole("link", { name: messages.landing.hero.start });
/** How many flights there have been since `land`. */
const flights = (page: Page) => page.evaluate(() => (window as unknown as { flights: number }).flights);
/** Opens the landing page and waits until the flight is ready, with its pictures decoded. */
async function land(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await page.waitForFunction(() => {
    const pictures = [...document.querySelectorAll<HTMLImageElement>(".flight img")];
    return pictures.length > 0 && Promise.all(pictures.map((img) => img.decode())).then(() => true);
  });
  await page.evaluate(() => {
    Object.assign(window, { flights: 0 });
    const sky = document.querySelector(".flight") as HTMLElement;
    new MutationObserver(() => sky.hidden || (window as unknown as { flights: number }).flights++).observe(sky, { attributeFilter: ["hidden"] });
  });
}

test("a link closes the sky over the page, changes the page under it, and opens it again", async ({ page }) => {
  await land(page);
  await page.evaluate(() => {
    const seen: Look[] = [];
    Object.assign(window, { seen });
    const sky = document.querySelector(".flight") as HTMLElement;
    const halves = [".flight-sky", ".flight-sea"].map((part) => sky.querySelector(part) as HTMLElement);
    const closed = (el: HTMLElement) => ["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(getComputedStyle(el).transform);
    const look = () => {
      seen.push({ path: location.pathname, flying: !sky.hidden, covered: !sky.hidden && halves.every(closed) });
      requestAnimationFrame(look);
    };
    look();
  });
  await start(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(flight(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: messages.start.heading })).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { seen: Look[] }).seen);
  expect(seen.find((s) => s.path === "/start")).toMatchObject({ flying: true, covered: true }); // nobody sees the change itself
});

test("every way on flies: the launcher, the menu and the header", async ({ page, isMobile }) => {
  await land(page);
  await leaveFirstScreen(page);
  await launchLink(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(flight(page)).toBeHidden();
  expect(await flights(page)).toBe(1);
  const header = page.locator(".site-header:visible");
  await header.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: messages.nav.check }).click();
  await expect(page).toHaveURL(/\/check$/);
  await expect(flight(page)).toBeHidden();
  expect(await flights(page)).toBe(2);
  if (isMobile) return;
  await header.getByRole("link", { name: messages.nav.compete, exact: true }).click();
  await expect(page).toHaveURL(/\/compete$/);
  await expect(flight(page)).toBeHidden();
  expect(await flights(page)).toBe(3);
});

test("a slow page stays behind the sky until it is there", async ({ page }) => {
  await land(page);
  await page.route(/_rsc=/, async (route) => {
    await new Promise((done) => setTimeout(done, 2500));
    await route.continue().catch(() => {});
  });
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: messages.nav.us }).click();
  await expect(page).toHaveURL(/\/us$/, { timeout: 10_000 });
  await expect(flight(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: messages.us.index.title })).toBeVisible();
});

test("Back to a place on the landing page shows that page again", async ({ page }) => {
  await land(page);
  await page.getByRole("link", { name: messages.landing.hero.dates }).click();
  await expect(page).toHaveURL(/#dates$/);
  await launchLink(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(flight(page)).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/#dates$/);
  await expect(page.locator("#dates")).toBeInViewport();
  await page.goForward();
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.getByRole("heading", { level: 1, name: messages.start.heading })).toBeVisible();
});

test("no flight back, to a new tab, to a place on the same page, or with reduced motion", async ({ page, context, isMobile }) => {
  await land(page);
  await start(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(flight(page)).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(start(page)).toBeVisible();
  if (!isMobile) {
    const [tab] = await Promise.all([context.waitForEvent("page"), start(page).click({ modifiers: ["ControlOrMeta"] })]);
    await tab.close();
    expect(new URL(page.url()).pathname).toBe("/");
  }
  await page.getByRole("link", { name: messages.landing.hero.dates }).click();
  await expect(page).toHaveURL(/#dates$/);
  expect(await flights(page)).toBe(1); // only the first one

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/check");
  await page.waitForTimeout(1500);
  await expect(flight(page)).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: messages.compete.title }).click();
  await expect(page).toHaveURL(/\/compete$/);
});
