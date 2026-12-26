// The comic above the footer: its captions, the film, and the printed page for those who don't want motion.
import { expect, test, type Page } from "@playwright/test";
import { END, SCENES } from "../src/components/landing/story/film";
import { messages as en } from "../src/messages/en";
import { messages as ur } from "../src/messages/ur-roman";

/** Scrolls to a time of the film. */
const to = (page: Page, time: number) =>
  page.locator(".story").evaluate((el: HTMLElement, part) => {
    const way = el.offsetHeight - (el.firstElementChild as HTMLElement).offsetHeight;
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + part * way, behavior: "instant" });
  }, time / END);
/** The middle of each scene. */
const MIDDLES = SCENES.map((end, i) => ((SCENES[i - 1] ?? 0) + Math.min(end, END)) / 2);
const caption = (page: Page) => page.locator(".story li[data-on] .story-caption");

for (const [language, { landing }] of [["en", en], ["ur", ur]] as const) {
  test(`the story tells every scene in a caption that nothing covers (${language})`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "lang", value: language, url: baseURL }]);
    await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
    await page.goto("/");
    for (const [i, time] of MIDDLES.entries()) {
      await to(page, time);
      await expect(caption(page)).toHaveText(landing.story.scenes[i]);
      await expect(caption(page)).toHaveCSS("opacity", "1");
      // wide enough, on the screen, below the header and clear of the chat's button
      const wrong = await caption(page).evaluate((el) => {
        const box = el.getBoundingClientRect();
        const over = (other: Element | null) => {
          const o = other?.getBoundingClientRect();
          return !!o && o.width > 0 && o.left < box.right && o.right > box.left && o.top < box.bottom && o.bottom > box.top;
        };
        return [box.left < 0 || box.right > innerWidth || box.bottom > innerHeight ? "off the screen" : "", over(document.querySelector(".site-header")) ? "under the header" : "", over(document.querySelector(".chat-launcher")) ? "under the chat button" : ""].filter(Boolean);
      });
      expect(wrong, landing.story.scenes[i]).toEqual([]);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("the film moves with the scroll, and stands still pictures in where there is no WebGL", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  await to(page, 0.6);
  const stage = page.locator(".story-stage");
  await expect(stage).toHaveAttribute("data-live", "true", { timeout: 30_000 });
  await expect(page.locator(".story li[data-on] img")).toBeHidden();
  const first = await stage.screenshot();
  await to(page, 5.3);
  await expect(caption(page)).toHaveText(en.landing.story.scenes[4]);
  expect((await stage.screenshot()).equals(first)).toBe(false);

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await to(page, 5.3);
  await expect(caption(page)).toHaveText(en.landing.story.scenes[4]);
  const still = page.locator(".story li[data-on] img");
  await expect(still).toBeVisible();
  await expect.poll(() => still.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await expect(stage).not.toHaveAttribute("data-live", "true");
});

test("on a phone the still pictures are upright ones, so no scene loses its sides", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => {
    sessionStorage.setItem("ufuqly-intro", "1");
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  for (const [i, t] of [0.6, 1.9, 2.8, 3.9, 5.3, 7.4, 8.5].entries()) {
    await to(page, t);
    await expect(caption(page)).toHaveText(en.landing.story.scenes[i]);
    // at least as high for its width as the screen: only its lower end can be outside
    await expect.poll(() => page.locator(".story li[data-on] img").evaluate((el: HTMLImageElement) => el.naturalWidth > 0 && el.naturalHeight / el.naturalWidth >= innerHeight / innerWidth)).toBe(true);
  }
});

test("with reduced motion the story is a printed page: every caption at once, and no film is fetched", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const film: string[] = [];
  page.on("request", (request) => /\/(him|room|hall|plane)[^/]*\.gz/.test(request.url()) && film.push(request.url()));
  await page.goto("/");
  await page.locator(".story h2").scrollIntoViewIfNeeded();
  await expect(page.locator(".story h2")).toHaveText(en.landing.story.title);
  for (const [i, text] of en.landing.story.scenes.entries()) {
    const panel = page.locator(".story li").nth(i);
    await panel.scrollIntoViewIfNeeded();
    await expect(panel.locator(".story-caption")).toBeVisible();
    await expect(panel.locator(".story-caption")).toHaveText(text);
    await expect.poll(() => panel.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.locator(".story canvas")).toBeHidden();
  expect(film).toEqual([]);
});
