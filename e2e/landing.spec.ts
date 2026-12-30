// The landing page and the header, on a phone and on a laptop. Nothing here calls Gemini or signs anyone in.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { busy } from "./busy";
import { leaveFirstScreen } from "./chat";
import { main, ready } from "./page";

const t = messages.landing;
const front = (page: Page) => page.locator(".service[data-front]");
/** Opens the page without the intro, with the cards on the screen and React in charge of them. */
async function toCards(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await ready(page.locator(".wheel-stage"));
  await page.locator(".wheel-stage").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
}

test("the menu links every student screen, never the admin page, and Esc closes it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  expect(await menu.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual(["/start", "/plan", "/saved", "/compete", "/check", "/us", "/settings"]);
  await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await menu.getByRole("link", { name: messages.nav.compete }).click();
  await expect(page).toHaveURL(/\/compete$/);
  await expect(menu).toBeHidden();
});

test("an address with the language in it leads to the plain one, and Your plan leads to the chat without a session", async ({ page, request }) => {
  for (const [from, to] of [["/en", "/"], ["/ur", "/"], ["/ur/compete", "/compete"], ["/en/check?x=1", "/check?x=1"]]) {
    const answer = await request.get(from, { maxRedirects: 0 });
    expect([answer.status(), answer.headers().location], from).toEqual([307, to]);
  }
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/start$/);
});

test("the first screen has one main button, and the chat's button waits until it is left", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(t.hero.title); // one line for a screen reader
  const hero = page.locator(".hero");
  await expect(hero.getByRole("link", { name: t.hero.start })).toBeInViewport({ ratio: 1 });
  await expect(hero.getByRole("link", { name: t.hero.start })).toHaveAttribute("href", "/start");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  const chat = page.locator(".chat-launcher");
  await expect(chat).toBeHidden();
  await leaveFirstScreen(page);
  await expect(chat).toBeVisible();
  await expect(chat).toHaveAttribute("href", "/start");
});

test("'Ufuqly tells you' is below the header while its lanes open, also on a short screen", async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 360, height: 640 } : { width: 1280, height: 620 });
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  const day = page.locator(".pitch-day");
  await expect(day).toHaveAttribute("style", /clip-path/); // the scene is ready
  await page.evaluate(() => {
    const [pitch, stage] = [".pitch", ".pitch-stage"].map((part) => document.querySelector<HTMLElement>(part)!);
    window.scrollTo({ top: pitch.getBoundingClientRect().top + scrollY + (pitch.offsetHeight - stage.offsetHeight) * 0.95, behavior: "instant" });
  });
  await expect(day).toHaveCSS("clip-path", "none");
  const [heading, header] = [await page.getByRole("heading", { name: t.pitch.title }).boundingBox(), await page.locator(".site-header").boundingBox()];
  expect(heading!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
});

test("the buttons and the arrow keys turn the cards both ways, in a loop", async ({ page }) => {
  await toCards(page);
  await expect(front(page)).toHaveAttribute("data-card", "plan");
  for (const id of ["check", "compete", "us", "remind", "plan"]) {
    await page.getByRole("button", { name: t.services.next }).click();
    await expect(front(page)).toHaveAttribute("data-card", id);
  }
  await page.getByRole("button", { name: t.services.previous }).click();
  await expect(front(page)).toHaveAttribute("data-card", "remind");
  await page.locator(".wheel-stage").press("ArrowRight");
  await expect(front(page)).toHaveAttribute("data-card", "plan");
  // a hidden card can't take the focus
  expect(await page.locator(".service:not([data-front])").evaluateAll((cards) => cards.every((c) => (c as HTMLElement).inert))).toBe(true);
});

test("dragging turns the cards without opening a link; a click opens the one in front", async ({ page, isMobile, context }) => {
  await toCards(page);
  const box = (await front(page).getByRole("link").boundingBox())!;
  const [x, y, far] = [box.x + box.width - 30, box.y + box.height / 2, isMobile ? 190 : 330];
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    const at = (type: "touchStart" | "touchMove" | "touchEnd", dx = 0) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x - dx, y }] });
    await at("touchStart");
    for (let i = 1; i <= 10; i++) await at("touchMove", (far * i) / 10);
    await at("touchEnd");
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - far, y, { steps: 10 });
    await page.mouse.up();
  }
  await expect(front(page)).not.toHaveAttribute("data-card", "plan"); // a quick hand can turn it by more than one
  await expect(page).toHaveURL(/\/$/);
  const link = front(page).getByRole("link");
  await link.click({ trial: true }); // once it has come to rest
  const to = (await link.getAttribute("href")) as string;
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${to}$`));
});

test("the shade behind the cards moves for a visitor who gets to it while the browser is busy", async ({ page }) => {
  const waits = await busy(page, ".services-shade");
  await page.addInitScript(() => {
    sessionStorage.setItem("ufuqly-intro", "1");
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...how) {
      draw.apply(this, how);
      const { dataset } = this.canvas as HTMLCanvasElement;
      dataset.drawn = `${Number(dataset.drawn ?? 0) + 1}`;
    };
  });
  await page.goto("/");
  await waits(".services-shade");
  const shade = page.locator(".services-shade");
  await shade.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const drawn = async () => Number(await shade.getAttribute("data-drawn"));
  const before = await drawn();
  await expect.poll(drawn).toBeGreaterThan(before + 10);
});

test("the big name moves for a visitor who gets to it while the browser is busy", async ({ page }) => {
  const waits = await busy(page, ".close");
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await waits(".close");
  await page.locator(".close").evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" }));
  await expect(page.locator(".close")).toHaveAttribute("data-live", "");
});

test("with reduced motion: no intro, everything in place, and the cards still turn", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate(() => "intro" in document.documentElement.dataset)).toBe(false);
  await expect(main(page).getByRole("heading", { name: t.pitch.title })).toBeVisible();
  await expect(page.locator(".pitch-day")).toHaveCSS("clip-path", "none");
  await ready(page.locator(".wheel-stage"));
  await page.getByRole("button", { name: t.services.next }).click();
  await expect(front(page)).toHaveAttribute("data-card", "check");
});
