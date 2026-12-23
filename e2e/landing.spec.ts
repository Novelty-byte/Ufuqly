// The landing page and the header, on a phone and on a laptop. Nothing here calls Gemini or signs anyone in.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";

const t = messages.landing;
const front = (page: Page) => page.locator(".service[data-front]");
const isFront = (page: Page, id: string) => expect(front(page)).toHaveAttribute("data-card", id);
/** Opens the page without the intro, with the cards on the screen and React in charge of them. */
async function toCards(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await page.waitForFunction(() => Object.keys(document.querySelector(".wheel-stage") ?? {}).some((k) => k.startsWith("__reactProps")));
  await page.locator(".wheel-stage").scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator(".service[data-front]").evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBeGreaterThan(270);
}

test("the menu links every student screen, never the admin page, and Esc closes it", async ({ page }) => {
  for (const path of ["/", "/check"]) {
    await page.goto(path);
    await page.getByRole("button", { name: "Menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu).toBeVisible();
    expect(await menu.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual(["/start", "/plan", "/compete", "/check", "/us", "/settings"]);
    expect(await page.locator('a[href^="/admin"]').count()).toBe(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: messages.nav.compete }).click();
  await expect(page).toHaveURL(/\/compete$/);
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
});

test("every other page has its own scene, and the header's glitch doesn't change what its links are called", async ({ page, isMobile }) => {
  const seen = new Set<string>();
  for (const path of ["/start", "/compete", "/check", "/us", "/settings"]) {
    await page.goto(path);
    const first = page.locator(".scene img").first();
    await expect.poll(() => first.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    seen.add((await first.getAttribute("src")) ?? "");
  }
  expect(seen.size).toBe(5);
  if (isMobile) return;
  const link = page.locator(".site-header").getByRole("link", { name: messages.nav.compete, exact: true });
  await link.hover();
  await expect(link).toHaveAccessibleName(messages.nav.compete);
  expect(await link.locator(".glitch").evaluate((el) => getComputedStyle(el).animationName)).toBe("glitch-word");
});

test("without a session, Your plan opens the chat and US costs says how to get some", async ({ page }) => {
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/start$/);
  await page.goto("/us");
  await expect(page.getByRole("heading", { name: messages.us.index.none })).toBeVisible();
});

test("the headline is one line for a screen reader, and nothing scrolls sideways", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(t.hero.title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("the buttons and the arrow keys turn the cards both ways, in a loop", async ({ page }) => {
  await toCards(page);
  await isFront(page, "plan");
  for (const id of ["check", "compete", "us", "remind", "plan"]) {
    await page.getByRole("button", { name: t.services.next }).click();
    await isFront(page, id);
  }
  await page.getByRole("button", { name: t.services.previous }).click();
  await isFront(page, "remind");
  await page.locator(".wheel-stage").press("ArrowRight");
  await isFront(page, "plan");
  // a hidden card can't take the focus
  expect(await page.locator(".service:not([data-front])").evaluateAll((cards) => cards.every((c) => (c as HTMLElement).inert))).toBe(true);
  for (const name of [t.services.next, t.services.previous]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  }
});

test("dragging brings up the next card without opening its link; a click opens it", async ({ page, isMobile, context }) => {
  await toCards(page);
  const link = front(page).getByRole("link");
  const box = await link.boundingBox();
  if (!box) throw new Error("no card");
  const [x, y] = [box.x + box.width - 30, box.y + box.height / 2];
  const far = isMobile ? 190 : 330;
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    const at = (type: string, dx: number) => touch.send("Input.dispatchTouchEvent", { type: type as "touchMove", touchPoints: type === "touchEnd" ? [] : [{ x: x - dx, y }] });
    await at("touchStart", 0);
    for (let i = 1; i <= 10; i++) await at("touchMove", (far * i) / 10);
    await at("touchEnd", 0);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - far, y, { steps: 10 });
    await page.mouse.up();
  }
  await isFront(page, "check");
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(1500); // the wheel comes to rest
  await front(page).getByRole("link").click();
  await expect(page).toHaveURL(/\/check$/);
});

test("with reduced motion: no intro, the still sun, everything in place, and the cards crossfade", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate(() => "intro" in document.documentElement.dataset)).toBe(false);
  await expect(page.getByRole("heading", { name: t.pitch.title })).toBeVisible();
  await expect(page.locator(".pitch-day")).toHaveCSS("clip-path", "none");
  await page.waitForTimeout(1500);
  await expect(page.locator(".sun[data-live]")).toHaveCount(0);
  await page.getByRole("button", { name: t.services.next }).click();
  await isFront(page, "check");
  await expect(front(page)).toHaveCSS("transform", "none");
});

test("without WebGL the still sun stays, and the page works", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await page.waitForTimeout(2500);
  await expect(page.locator(".sun[data-live]")).toHaveCount(0);
  await expect(page.locator(".sun img")).toHaveCSS("opacity", "1");
  expect(errors).toEqual([]);
});
