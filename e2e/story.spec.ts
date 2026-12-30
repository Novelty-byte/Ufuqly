// The comic above the footer: its captions, the film, and the pictures for those without WebGL or motion.
import { expect, test, type Page } from "@playwright/test";
import { END, SCENES } from "../src/components/landing/story/film";
import { messages as en } from "../src/messages/en";
import { messages as ur } from "../src/messages/ur-roman";
import { busy } from "./busy";

/** Opens the page and gives a way to scroll to the middle of a scene. */
async function open(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.goto("/");
  return (scene: number) =>
    page.locator(".story").evaluate((el: HTMLElement, part) => {
      const way = el.offsetHeight - (el.firstElementChild as HTMLElement).offsetHeight;
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + part * way, behavior: "instant" });
    }, ((SCENES[scene - 1] ?? 0) + Math.min(SCENES[scene], END)) / 2 / END);
}
const caption = (page: Page) => page.locator(".story li[data-on] .story-caption");
const still = (page: Page) => page.locator(".story li[data-on] img");

// The longer words on the smaller screen.
test("the film plays, and every scene has a caption that nothing covers", async ({ page, context, baseURL, isMobile }) => {
  await context.addCookies([{ name: "lang", value: isMobile ? "ur" : "en", url: baseURL }]);
  const to = await open(page);
  for (const [i, text] of (isMobile ? ur : en).landing.story.scenes.entries()) {
    await to(i);
    await expect(caption(page)).toHaveText(text);
    await expect(caption(page)).toHaveCSS("opacity", "1");
    if (i === 0) await expect(page.locator(".story-stage")).toHaveAttribute("data-live", "true", { timeout: 30_000 });
    const covered = await caption(page).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const over = [".site-header", ".chat-launcher"].filter((part) => {
        const o = document.querySelector(part)?.getBoundingClientRect();
        return o && o.width > 0 && o.left < box.right && o.right > box.left && o.top < box.bottom && o.bottom > box.top;
      });
      return [...over, ...(box.left < 0 || box.right > innerWidth || box.bottom > innerHeight ? ["the screen's edge"] : [])];
    });
    expect(covered, text).toEqual([]);
  }
});

test("the story moves for a visitor who gets to it while the browser is busy", async ({ page }) => {
  const waits = await busy(page, ".story");
  const to = await open(page);
  await waits(".story");
  await to(3);
  await expect(caption(page)).toHaveText(en.landing.story.scenes[3]);
});

test("without WebGL each scene is a still picture, an upright one on a phone so that it keeps its sides", async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const to = await open(page);
  for (const i of SCENES.keys()) {
    await to(i);
    await expect(caption(page)).toHaveText(en.landing.story.scenes[i]);
    await expect.poll(() => still(page).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    if (isMobile) expect(await still(page).evaluate((el: HTMLImageElement) => el.naturalHeight / el.naturalWidth >= innerHeight / innerWidth)).toBe(true);
  }
});

test("with reduced motion the story is a printed page, and no film is fetched", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const film: string[] = [];
  page.on("request", (request) => /\/(him|room|hall|plane)[^/]*\.gz/.test(request.url()) && film.push(request.url()));
  await page.goto("/");
  await page.locator(".story h2").scrollIntoViewIfNeeded();
  await expect(page.locator(".story .story-caption")).toHaveText(en.landing.story.scenes);
  for (const text of await page.locator(".story .story-caption").all()) await expect(text).toBeVisible();
  await expect(page.locator(".story canvas")).toBeHidden();
  expect(film).toEqual([]);
});
