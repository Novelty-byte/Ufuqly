// "Same marks, two boards" on the landing page. The clock is the test's own, so a slow computer can't change the story.
import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { busy } from "./busy";

const t = messages.landing.boards;

/** The two students: which words are out, and whether the marksheet is over the horizon, under it or half-way through. */
const race = (page: Page) =>
  page.locator(".boards-lane").evaluateAll((lanes) =>
    lanes.map((lane) => {
      const box = (q: string) => (lane.querySelector(q) as Element).getBoundingClientRect();
      const words = [...lane.querySelectorAll<HTMLElement>(".boards-say")].find((say) => Number(getComputedStyle(say).opacity) > 0.9);
      const [sheet, line] = [box(".boards-sheet"), box(".boards-shade").top + 5];
      return `${words?.dataset.say ?? "nothing"} ${sheet.bottom <= line ? "over" : sheet.top >= line ? "under" : "half-way"}`;
    }),
  );
const pickers = (page: Page) => page.locator(".boards-pick").evaluateAll((all) => all.map((pick) => (pick as HTMLSelectElement).value));
/** Opens the page with the story wound back and waiting, then brings it to the middle of the screen. */
async function toBoards(page: Page) {
  const now = Date.now();
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.clock.install({ time: now });
  await page.goto("/");
  await expect(page.locator(".boards-race")).toHaveAttribute("data-mode", "auto");
  await page.clock.pauseAt(now + 600_000);
  await page.clock.runFor(3000); // the rest of the page starts up
  expect(await race(page)).toEqual(["waiting under", "waiting under"]); // it waits to be seen
  await page.locator(".boards-scene").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
}

test("the pairs follow each other by themselves, each with its own ending", async ({ page }) => {
  await toBoards(page);
  const ends: string[] = [];
  for (let i = 0; i < 160 && ends.length < 4; i++) {
    await page.clock.runFor(400);
    const [names, [one, other]] = [await pickers(page), await race(page)];
    const now = `${names[0]} ${one}, ${names[1]} ${other}`;
    if (one.startsWith("end") && other.startsWith("end") && ends.at(-1) !== now) ends.push(now);
  }
  expect(ends).toEqual(["Karachi end over, Punjab end under", "Federal end half-way, Quetta end over", "Peshawar end under, Hyderabad end over", "Karachi end over, Punjab end under"]);
});

test("a visitor who leaves in the middle and comes back sees the first pair again, with its own ending", async ({ page }) => {
  await toBoards(page);
  for (let i = 0; i < 80 && (await pickers(page))[0] !== "Federal"; i++) await page.clock.runFor(400);
  expect(await pickers(page)).toEqual(["Federal", "Quetta"]);
  await page.clock.resume();
  await page.locator('a[href="/example"]').first().evaluate((link) => (link as HTMLElement).click());
  await page.waitForURL("**/example");
  await page.goBack();
  await expect(page.locator(".boards-race")).toBeVisible();
  await page.locator(".boards-scene").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const ends: string[] = [];
  await expect
    .poll(async () => {
      const [names, [one, other]] = [await pickers(page), await race(page)];
      if (one.startsWith("end") && other.startsWith("end")) ends.push(`${names[0]} ${one}, ${names[1]} ${other}`);
      return ends[0];
    }, { timeout: 30_000 })
    .toBe("Karachi end over, Punjab end under");
});

test("the story goes on for a visitor who gets to it while the browser is busy", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  const waits = await busy(page, ".boards-race");
  await page.goto("/");
  await waits(".boards-race");
  const first = await pickers(page);
  await page.locator(".boards-scene").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(() => pickers(page), { timeout: 20_000 }).not.toEqual(first); // the next pair
});

test("pause stops it, a picked pair plays once and stays, and play goes on to the next pair", async ({ page }) => {
  await toBoards(page);
  const section = page.locator("#boards");
  const button = (name: string) => section.getByRole("button", { name });
  const picture = () => section.locator(".boards-scene *").evaluateAll((all) => all.map((el) => getComputedStyle(el).transform).join());
  await page.clock.runFor(4200); // Karachi's marksheet is on its way
  await button(t.pause).click();
  const stopped = await picture();
  await page.clock.runFor(5000);
  expect(await picture()).toBe(stopped);

  await section.getByLabel(t.pick[0]).selectOption("Federal");
  await expect(section.getByRole("status")).toHaveText("Federal: Risky. Result 9 September. Papers 30 September to 21 October. Punjab: Too late. Result 23 September. Papers from 14 October.");
  await page.clock.runFor(28_000);
  expect([await race(page), await pickers(page)]).toEqual([["end half-way", "end under"], ["Federal", "Punjab"]]);

  await button(t.play).click();
  await page.clock.runFor(3000);
  expect(await pickers(page)).toEqual(["Federal", "Quetta"]);
});

test("with reduced motion every board gives its answer at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.locator("#boards");
  const first = section.getByLabel(t.pick[0]);
  const { ready, tight, late } = t.verdicts;
  await expect(section.getByRole("button")).toHaveCount(0); // nothing moves, so there is nothing to stop
  const expected = { Quetta: ready, Karachi: ready, Hyderabad: ready, Federal: tight, Peshawar: late };
  for (const [board, answer] of Object.entries(expected)) {
    await first.selectOption(board);
    await expect(section.locator(".boards-verdict"), board).toHaveText([answer, late]); // the other one is Punjab
  }
});
