import { expect, test, type Page } from "@playwright/test";
import { fakeTurns, launcher, phase, textBox } from "./chat";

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
/** Is the window drawn (and clickable) near its left edge, where only the message bar reaches? */
const barDrawn = (page: Page) =>
  shell(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.left + 24, box.bottom - 28));
  });

test("hovering only widens the launcher into a message bar, which closes again when the mouse leaves", async ({ page }) => {
  await page.goto("/");
  await expect(launcher(page)).toBeVisible();
  expect((await launcher(page).boundingBox())?.width).toBe(208);
  await launcher(page).hover();
  await expect.poll(async () => (await launcher(page).boundingBox())?.width).toBe(400);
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
  await expect.poll(async () => (await launcher(page).boundingBox())?.width).toBe(400);
  await recordMorph(page);
  await launcher(page).click({ position: { x: 30, y: 28 } }); // the message bar's edge, outside the launcher's own shape
  await expect(shell(page)).toHaveAttribute("data-phase", "open");
  await expect(textBox(page)).toBeFocused();
  // one shape that grows: many different clips on the way
  expect(new Set((await morph(page)).map((s) => s.clip)).size).toBeGreaterThan(8);

  await page.mouse.move(40, 40);
  await page.waitForTimeout(800);
  expect(await phase(page)).toBe("open");

  const box = await shell(page).boundingBox();
  expect(box?.width).toBe(400);
  expect(box?.height).toBeLessThanOrEqual(900 * 0.8);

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

for (const key of ["Enter", "Space"]) {
  test(`${key} opens it from the keyboard`, async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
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
