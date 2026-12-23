import { expect, test, type Locator, type Page } from "@playwright/test";
import { chatPage, fakeTurns, launcher, phase, textBox } from "./chat";
import { messages } from "../src/messages/en";

/** Records every phase and clip the window goes through from now on. */
async function recordMorph(page: Page) {
  await page.evaluate(() => {
    const shell = document.querySelector("[data-phase]") as HTMLElement;
    const seen: { phase: string; clip: string }[] = [];
    (window as unknown as { seen: typeof seen }).seen = seen;
    new MutationObserver(() => seen.push({ phase: shell.dataset.phase ?? "", clip: shell.style.clipPath })).observe(shell, { attributes: true });
  });
}
const morph = (page: Page) => page.evaluate(() => (window as unknown as { seen: { phase: string; clip: string }[] }).seen);

const shell = (page: Page) => page.locator("[data-phase]");
/** x, y, width and height in whole pixels: a third of the screen is rarely a whole number. */
const place = async (target: Locator) => {
  const box = await target.boundingBox();
  return box && [box.x, box.y, box.width, box.height].map(Math.round);
};
/** Is the window drawn (and clickable) near its left edge, where only the message bar reaches? */
const barDrawn = (page: Page) =>
  shell(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.left + 24, box.bottom - 28));
  });

test("hovering only widens the launcher into a message bar, which closes again when the mouse leaves", async ({ page }) => {
  await page.goto("/");
  await expect(launcher(page)).toBeVisible();
  expect(await place(launcher(page))).toEqual([616, 824, 208, 56]); // the bottom middle
  await launcher(page).hover();
  await expect.poll(() => place(launcher(page))).toEqual([490, 824, 460, 56]);
  await expect.poll(() => barDrawn(page)).toBe(true);
  await expect(page.locator(".chat-bar")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(800); // resting on it never opens the chat
  expect(await phase(page)).toBe("closed");

  await page.mouse.move(40, 40);
  await expect.poll(async () => (await launcher(page).boundingBox())?.width).toBe(208);
  await expect.poll(() => barDrawn(page)).toBe(false);
  expect(await phase(page)).toBe("closed");
});

test("a click opens the chat, and it stays open when the mouse leaves; the close button closes it", async ({ page }) => {
  await page.goto("/");
  await launcher(page).hover();
  await expect.poll(() => place(launcher(page))).toEqual([490, 824, 460, 56]);
  await recordMorph(page);
  await launcher(page).click({ position: { x: 30, y: 28 } }); // the message bar's edge, outside the launcher's own shape
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await expect(textBox(page)).toBeFocused();
  // one shape that grows: different clips on the way (a jump would show 2; one stall of 300 ms still leaves 8)
  expect(new Set((await morph(page)).map((s) => s.clip)).size).toBeGreaterThan(4);

  await page.mouse.move(40, 40);
  await page.waitForTimeout(800);
  expect(await phase(page)).toBe("open");

  // the right third of the screen: the words move beside it, and the night sky runs on behind it
  expect(await place(shell(page))).toEqual([960, 84, 460, 796]); // under the 64px header
  const rightEdge = async (part: string) => {
    const box = await page.locator(part).boundingBox();
    return Math.round((box?.x ?? 0) + (box?.width ?? 0));
  };
  await expect.poll(() => rightEdge(".hero-text")).toBeLessThanOrEqual(960);
  expect(await rightEdge(".hero")).toBe(1440);

  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(shell(page)).toHaveAttribute("data-phase", "closed");
  await expect(launcher(page)).toBeFocused();
  await expect.poll(async () => (await launcher(page).boundingBox())?.width).toBe(208);
});

test("Esc closes it, and the conversation is kept", async ({ page }) => {
  await fakeTurns(page, {});
  await page.goto("/");
  await launcher(page).click();
  await expect(textBox(page)).toBeFocused();
  await page.keyboard.type("I am in class 12");
  await page.keyboard.press("Enter");
  await expect(page.getByText("What year were you born?")).toBeVisible();

  await page.mouse.move(720, 850); // over the launcher's place: at most the message bar shows
  await page.keyboard.press("Escape");
  await expect(shell(page)).toHaveAttribute("data-phase", "closed");
  await expect(launcher(page)).toBeFocused();
  await page.waitForTimeout(500);
  expect(await phase(page)).toBe("closed");

  await launcher(page).click();
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await expect(page.getByText("I am in class 12")).toBeVisible();
});

test("the open chat starts under the page's header, and a narrower window opens it over the page as before", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await page.addStyleTag({ content: ":root { --site-header: 72px }" });
  await expect.poll(async () => (await shell(page).boundingBox())?.y).toBe(92);
  expect((await shell(page).boundingBox())?.height).toBe(900 - 72 - 40);

  await page.setViewportSize({ width: 900, height: 800 });
  await expect.poll(async () => (await shell(page).boundingBox())?.width).toBe(400);
  expect((await shell(page).boundingBox())?.x).toBe(250);
  expect(await page.locator("body").evaluate((el) => getComputedStyle(el).paddingRight)).toBe("0px");
});

for (const key of ["Enter", "Space"]) {
  test(`${key} opens it from the keyboard`, async ({ page }) => {
    await page.goto("/");
    await launcher(page).focus();
    await expect(launcher(page)).toBeFocused();
    await page.keyboard.press(key);
    await expect(textBox(page)).toBeFocused();
    await expect(textBox(page)).toHaveValue("");
  });
}

test("Esc halfway through opening closes it again", async ({ page }) => {
  await page.goto("/");
  await launcher(page).click();
  await page.waitForTimeout(120);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed");
  await launcher(page).press("Enter");
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
});

test("with reduced motion it opens and closes without the morph", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await recordMorph(page);
  await launcher(page).click();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed");
  const seen = await morph(page);
  expect(seen.map((s) => s.phase)).toEqual(["open", "closed"]);
  expect(seen.every((s) => s.clip === "")).toBe(true);
});

// Next keeps the last few pages in the document, hidden, so their styles must not reach the page on the screen.
test("the full chat page has the whole width and carries the conversation on; the open chat left behind takes no room", async ({ page }) => {
  await fakeTurns(page, {});
  await page.goto("/");
  const header = page.locator(".site-header:visible");
  const room = () => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.body).getPropertyValue("--chat-room"))));
  await launcher(page).click();
  await textBox(page).fill("I am in class 12");
  await page.keyboard.press("Enter");
  await expect(page.getByText("What year were you born?")).toBeVisible();
  await expect.poll(room).toBe(480);
  await page.getByRole("link", { name: messages.chat.window.full }).click();
  await expect(page).toHaveURL(/\/start$/);
  await expect(chatPage(page).getByText("I am in class 12")).toBeVisible();
  await expect(chatPage(page).getByRole("textbox")).toBeFocused();
  await expect.poll(room).toBe(0);
  expect(await place(chatPage(page))).toEqual([496, 76, 792, 804]);
  await expect(header.getByRole("link", { name: messages.nav.start })).toBeHidden(); // it leads here

  await header.getByRole("link", { name: messages.nav.compete }).click();
  await expect(page.getByRole("heading", { level: 1, name: messages.compete.title })).toBeVisible();
  await expect.poll(room).toBe(0);

  // the skip link leads to the page on the screen, not to the hidden landing page
  await page.locator(".skip-link:visible").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (document.querySelector(":target") as HTMLElement | null)?.checkVisibility())).toBe(true);
});
