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

test("hover opens it, and moving the mouse away doesn't close it; the close button does", async ({ page }) => {
  await page.goto("/");
  await recordMorph(page);
  await launcher(page).hover();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
  await expect(textBox(page)).toBeFocused();
  // one shape that grows: many different clips on the way
  expect(new Set((await morph(page)).map((s) => s.clip)).size).toBeGreaterThan(8);

  await page.mouse.move(40, 40);
  await page.waitForTimeout(800);
  expect(await phase(page)).toBe("open");

  const box = await page.locator("[data-phase]").boundingBox();
  expect(box?.width).toBe(400);
  expect(box?.height).toBeLessThanOrEqual(900 * 0.8);

  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed");
  await expect(launcher(page)).toBeFocused();
});

test("passing over the launcher doesn't open it; resting on it does", async ({ page }) => {
  // the page's own clock stands still, so a slow computer can't turn a pass into a rest
  await page.clock.install();
  await page.goto("/");
  await expect(launcher(page)).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);
  await launcher(page).hover();
  await page.clock.runFor(120);
  await page.mouse.move(40, 40);
  await page.clock.runFor(1000);
  expect(await phase(page)).toBe("closed");
  await launcher(page).hover();
  await page.clock.runFor(170);
  await expect(page.locator("[data-phase]")).not.toHaveAttribute("data-phase", "closed");
});

test("Esc closes it, it stays closed under a resting mouse, and the conversation is kept", async ({ page }) => {
  await fakeTurns(page, {});
  await page.goto("/");
  await launcher(page).hover();
  await expect(textBox(page)).toBeFocused();
  await page.keyboard.type("I am in class 12");
  await page.keyboard.press("Enter");
  await expect(page.getByText("What year were you born?")).toBeVisible();

  await page.mouse.move(700, 850); // over the launcher's place
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "closed");
  await expect(launcher(page)).toBeFocused();
  await page.mouse.move(720, 850);
  await page.waitForTimeout(500);
  expect(await phase(page)).toBe("closed");

  // leaving and coming back opens it again, where the student left off
  await page.mouse.move(40, 40);
  await launcher(page).hover();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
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
