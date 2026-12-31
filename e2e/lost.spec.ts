// The 404 and the page that broke. Nothing here signs in or writes anything.
import { expect, test, type Page } from "@playwright/test";
import { messages as en } from "../src/messages/en";
import { messages as ur } from "../src/messages/ur-roman";
import { fitsPhone, main, ready } from "./page";

const slider = (page: Page) => main(page).getByRole("slider");
/** Where the plane and the digits' halves are now, once nothing moves. */
const scene = (page: Page) =>
  page.evaluate(async () => {
    const root = document.querySelector(".lost") as HTMLElement;
    await Promise.all(root.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)));
    return {
      plane: (root.querySelector(".lost-plane") as HTMLElement).getBoundingClientRect().x,
      apart: [...root.querySelectorAll(".lost-code > span > span:first-child")].map((half) => Math.abs(Math.round(parseFloat(getComputedStyle(half).translate) || 0))),
    };
  });

test("an address with no page gets our 404, whatever its shape, and real addresses don't", async ({ request }) => {
  // in the first HTML, so a slow phone doesn't wait for JavaScript to see it
  const title = (t: { lost: { title: string }; site: { name: string } }) => `<title>${t.lost.title} | ${t.site.name}</title>`.replaceAll("'", "&#x27;");
  const html = async (path: string, cookie = "") => (await request.get(path, { headers: { cookie } })).text();
  for (const path of ["/nope", "/nope/deeper/still", "/en-nope", "/administrator"]) {
    const text = await html(path);
    expect(text, path).toContain(title(en));
    expect(text, path).toMatch(/<h1[^>]*>This page doesn/);
    expect(text, path).toContain('<meta name="robots" content="noindex"');
  }
  expect(await html("/nope", "lang=ur")).toContain(title(ur));

  for (const path of ["/", "/example", "/start"]) expect(await html(path), path).not.toContain(title(en));
  for (const path of ["/share.jpg", "/site.webmanifest"]) expect((await request.get(path)).status(), path).toBe(200);
  // these answer for themselves: nothing of ours stands in for them
  for (const path of ["/api/nope", "/_next/static/nope.js"]) expect((await request.get(path)).status(), path).toBe(404);
});

test("the plane is pulled along with the keyboard, the 404 closes, and it can fly again", async ({ page }) => {
  await page.goto("/nope");
  await expect(main(page).getByRole("heading", { level: 1, name: en.lost.title })).toBeVisible();
  await ready(slider(page));
  const start = await scene(page);
  expect(Math.min(...start.apart)).toBeGreaterThan(5);
  await fitsPhone(page);

  await slider(page).focus();
  await page.keyboard.press("PageUp");
  await expect(slider(page)).not.toHaveValue("0");
  expect((await scene(page)).plane).toBeGreaterThan(start.plane);

  await page.keyboard.press("End");
  await expect(main(page).getByText(en.lost.found)).toBeVisible();
  expect((await scene(page)).apart).toEqual([0, 0, 0]);
  await fitsPhone(page);

  await main(page).getByRole("button", { name: en.lost.again }).tap();
  await expect(slider(page)).toHaveValue("0");
  await expect(slider(page)).toBeFocused();
  expect((await scene(page)).apart).toEqual(start.apart);

  await main(page).getByRole("link", { name: en.lost.home }).tap();
  await page.waitForURL((url) => url.pathname === "/");
});

test("a finger pulls the plane", async ({ page }) => {
  await page.goto("/nope");
  await ready(slider(page));
  await scene(page);
  const box = (await slider(page).boundingBox())!;
  const y = box.y + box.height / 2;
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  await send("touchStart", box.x + 50);
  for (let x = 70; x <= 380; x += 20) await send("touchMove", box.x + x);
  await send("touchEnd");
  await expect(main(page).getByText(en.lost.found)).toBeVisible();
});

test("with reduced motion nothing moves by itself, and the scene still works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/nope");
  await ready(slider(page));
  expect(await page.evaluate(() => document.querySelector(".lost")!.getAnimations({ subtree: true }).length)).toBe(0);
  await slider(page).focus();
  await page.keyboard.press("End");
  await expect(main(page).getByText(en.lost.found)).toBeVisible();
  expect(await page.evaluate(() => document.querySelector(".lost")!.getAnimations({ subtree: true }).length)).toBe(0);
});

test("a page that broke says so, and Try again brings it back", async ({ page }) => {
  let down = true;
  await page.route("**/_next/static/chunks/*.js*", async (route) => {
    const response = await route.fetch();
    return down && (await response.text()).includes("lost-slider") ? route.abort() : route.fulfill({ response });
  });
  await page.goto("/nope");
  await expect(main(page).getByRole("heading", { level: 1, name: en.broken.title })).toBeVisible();
  await expect(main(page).getByText(en.broken.text)).toBeVisible();
  await fitsPhone(page);
  down = false;
  await main(page).getByRole("button", { name: en.broken.again }).tap();
  await expect(main(page).getByRole("heading", { level: 1, name: en.lost.title })).toBeVisible();
  await ready(slider(page));
});
