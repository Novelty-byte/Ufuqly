// The flight between two pages, on a laptop. Nothing here calls Gemini or signs anyone in.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { launchLink } from "./chat";
import { ready } from "./page";

type Look = { path: string; flying: boolean; covered: boolean };
const start = (page: Page) => page.locator(".hero").getByRole("link", { name: messages.landing.hero.start });
/** Every frame since `land`: the page's address, and whether the sky is over it. */
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: Look[] }).seen);
/** Opens the landing page and waits until the flight is ready, with its pictures decoded. */
async function land(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await page.waitForFunction(() => {
    const pictures = [...document.querySelectorAll<HTMLImageElement>(".flight img")];
    return pictures.length > 0 && Promise.all(pictures.map((img) => img.decode())).then(() => true);
  });
  await page.evaluate(() => {
    const looks: Look[] = [];
    Object.assign(window, { seen: looks });
    const sky = document.querySelector(".flight") as HTMLElement;
    const halves = [".flight-sky", ".flight-sea"].map((part) => sky.querySelector(part) as HTMLElement);
    const closed = (el: HTMLElement) => ["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(getComputedStyle(el).transform);
    const look = () => {
      looks.push({ path: location.pathname, flying: !sky.hidden, covered: !sky.hidden && halves.every(closed) });
      requestAnimationFrame(look);
    };
    look();
  });
}
const landed = async (page: Page, heading: string) => {
  await expect(page.locator(".flight")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
};

test("a link closes the sky over the page, changes the page under it, and opens it again; Back has no flight", async ({ page }) => {
  await land(page);
  await start(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await landed(page, messages.start.heading);
  expect((await seen(page)).find((s) => s.path === "/start")).toMatchObject({ flying: true, covered: true }); // nobody sees the change itself
  await page.goBack();
  await expect(start(page)).toBeVisible();
  const looks = await seen(page);
  expect(looks.slice(looks.findLastIndex((s) => s.path === "/start") + 1).some((s) => s.flying)).toBe(false);
});

test("Back to a place on the landing page shows that page again", async ({ page }) => {
  await land(page);
  await page.getByRole("link", { name: messages.landing.hero.dates }).click();
  await expect(page).toHaveURL(/#dates$/);
  expect((await seen(page)).some((s) => s.flying)).toBe(false); // a place on the same page needs no flight
  await launchLink(page).click();
  await expect(page).toHaveURL(/\/start$/);
  await landed(page, messages.start.heading);
  await page.goBack();
  await expect(page).toHaveURL(/\/#dates$/);
  await expect(page.locator("#dates")).toBeInViewport();
});

test("no flight to a new tab, or with reduced motion", async ({ page, context }) => {
  await land(page);
  const [tab] = await Promise.all([context.waitForEvent("page"), start(page).click({ modifiers: ["ControlOrMeta"] })]);
  await tab.close();
  expect((await seen(page)).some((s) => s.flying)).toBe(false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await ready(start(page));
  await start(page).click();
  await landed(page, messages.start.heading);
  await expect(page.locator(".flight")).toHaveCount(0);
});
