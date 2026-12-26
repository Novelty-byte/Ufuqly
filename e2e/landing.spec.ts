// The landing page and the header, on a phone and on a laptop. Nothing here calls Gemini or signs anyone in.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { launchLink, leaveFirstScreen } from "./chat";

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
    expect(await menu.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual(["/start", "/plan", "/saved", "/compete", "/check", "/us", "/settings"]);
    expect(await page.locator('a[href^="/admin"]').count()).toBe(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: messages.nav.compete }).click();
  await expect(page).toHaveURL(/\/compete$/);
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).locator("[aria-current=page]")).toHaveText(messages.nav.compete);
});

test("an address with the language in it leads to the plain one", async ({ request }) => {
  for (const [from, to] of [["/en", "/"], ["/ur", "/"], ["/ur/compete", "/compete"], ["/en/check?x=1", "/check?x=1"]]) {
    const answer = await request.get(from, { maxRedirects: 0 });
    expect([answer.status(), answer.headers().location], from).toEqual([307, to]);
  }
});

test("every other page has its own scene, and the header's ASCII wave doesn't change what its links are called", async ({ page, isMobile }) => {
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
  await expect(link).toHaveText(messages.nav.compete);
});

test("under the mouse each letter turns into a sign and back before the next but one, all within 0.7 seconds", async ({ page, isMobile, context, baseURL }) => {
  test.skip(isMobile, "no mouse");
  for (const value of ["en", "ur"]) {
    await context.addCookies([{ name: "lang", value, url: baseURL as string }]);
    await page.goto("/check");
    const wave = async (button: Locator) => {
      await page.mouse.move(0, 300); // the menu opens with the mouse already on Close
      const [width, words] = [(await button.boundingBox())?.width, await button.innerText()];
      await expect(button).toHaveAccessibleName(words); // not letter by letter
      await button.hover();
      const turns = await button.locator(".ascii > span").evaluateAll((letters) =>
        letters.map((el) => getComputedStyle(el, "::after")).filter((sign) => sign.animationName === "ascii-sign").map((sign) => {
          const start = parseFloat(sign.animationDelay) * 1000;
          return { start, end: start + parseFloat(sign.animationDuration) * 1000 };
        }),
      );
      expect(turns.length, words).toBe(words.replace(/\s/g, "").length);
      turns.forEach((turn, i) => {
        expect(turn.end, words).toBeLessThanOrEqual(700);
        if (turns[i + 1]) expect(turns[i + 1].start, words).toBeGreaterThan(turn.start);
        if (turns[i + 2]) expect(turn.end, words).toBeLessThanOrEqual(turns[i + 2].start + 0.01);
      });
      expect((await button.boundingBox())?.width, words).toBe(width); // nothing around it moves
    };
    for (const button of await page.locator(".site-bar :is(.site-link, .site-cta, [aria-haspopup])").all()) await wave(button);
    await page.locator(".site-bar [aria-haspopup]").click();
    const links = page.locator(".site-menu li a");
    await expect(links).toHaveCount(7);
    await expect.poll(() => page.locator(".site-menu li").last().evaluate((el) => el.getAnimations().length)).toBe(0); // the links have come in
    for (const button of await page.locator(".site-menu :is(li a, .menu-toggle)").all()) await wave(button);
  }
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

test("each card has its photo, in colour only in front, and its words fit", async ({ page }) => {
  await toCards(page);
  const lit = (id: string) => page.locator(`.service[data-card="${id}"] .service-photo-lit`);
  await expect(lit("plan")).toHaveCSS("clip-path", "inset(0px)");
  await expect(lit("check")).toHaveCSS("clip-path", "inset(50% 0px)");
  for (const id of ["check", "compete", "us", "remind", "plan"]) {
    await page.getByRole("button", { name: t.services.next }).click();
    await isFront(page, id);
    await expect(lit(id)).toHaveCSS("clip-path", "inset(0px)");
    await expect.poll(() => lit(id).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    expect(await front(page).locator(".service-face").evaluate((el) => el.scrollHeight - el.clientHeight), id).toBe(0);
    expect((await front(page).locator(".service-photo").boundingBox())?.height, id).toBeGreaterThan(120);
  }
});

test("the footer's photo stands beside the words on a laptop, and a phone never loads it", async ({ page, isMobile }) => {
  await page.goto("/");
  const photo = page.locator(".close-campus");
  await page.locator(".close-ask").scrollIntoViewIfNeeded();
  if (isMobile) {
    await expect(photo).toBeHidden();
    expect(await photo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(0);
    return;
  }
  await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const [words, campus] = [await page.locator(".close-ask .land-button").boundingBox(), await photo.boundingBox()];
  expect(campus?.x).toBeGreaterThan((words?.x ?? 0) + (words?.width ?? 0));
});

test("with reduced motion: no intro, everything in place, and the cards crossfade", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate(() => "intro" in document.documentElement.dataset)).toBe(false);
  await expect(page.getByRole("heading", { name: t.pitch.title })).toBeVisible();
  await expect(page.locator(".pitch-day")).toHaveCSS("clip-path", "none");
  await page.getByRole("button", { name: t.services.next }).click();
  await isFront(page, "check");
  await expect(front(page)).toHaveCSS("transform", "none");
});

test("each board's name stays inside its own bar when the screen changes width after the chart has risen", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  for (const [from, to] of [[390, 1351], [1351, 390]]) {
    await page.setViewportSize({ width: from, height: 640 });
    await page.goto("/");
    // the entrance hides the names once it's ready, and is over when the last one is solid; it's skipped if the chart is on the screen before that
    const last = page.locator(".column-name").last();
    await expect(last).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await page.locator(".columns").scrollIntoViewIfNeeded();
    await expect(last).toHaveCSS("opacity", "1");
    await page.setViewportSize({ width: to, height: 640 });
    const outside = await page.locator(".column").evaluateAll((bars) =>
      bars.filter((bar) => {
        const [b, n] = [bar, bar.querySelector(".column-name") as Element].map((el) => el.getBoundingClientRect());
        const [left, right] = [n.left - b.left, b.right - n.right];
        return left < 0 || right < 0 || (innerWidth < 768 && Math.abs(left - right) > 1);
      }).map((bar) => bar.textContent),
    );
    expect(outside, `${from} to ${to}`).toEqual([]);
  }
});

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
/** Opens the page with the story wound back and waiting, and a clock that only the test moves: on a slow computer the story can't run ahead. */
async function toBoards(page: Page) {
  const now = Date.now();
  await page.addInitScript(() => sessionStorage.setItem("ufuqly-intro", "1"));
  await page.clock.install({ time: now });
  await page.goto("/");
  await expect(page.locator(".boards-race")).toHaveAttribute("data-mode", "auto");
  await page.clock.pauseAt(now + 600_000);
  await page.clock.runFor(3000); // the rest of the page starts up
}
const show = (page: Page) => page.locator(".boards-scene").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

test("two boards: the pairs follow each other by themselves, while they're on the screen", async ({ page }) => {
  await toBoards(page);
  const date = page.locator(".boards-date");
  await page.clock.runFor(5000);
  expect(await race(page)).toEqual(["waiting under", "waiting under"]); // wound back, and it waits to be seen
  await expect(date).toHaveText("27JulyDays left: 71");
  await show(page);
  const ends: string[] = [];
  for (let i = 0; i < 160 && ends.length < 4; i++) {
    await page.clock.runFor(400);
    const [names, [one, other]] = [await pickers(page), await race(page)];
    const now = `${names[0]} ${one}, ${names[1]} ${other}`;
    if (one.startsWith("end") && other.startsWith("end") && ends.at(-1) !== now) ends.push(now);
  }
  expect(ends).toEqual(["Karachi end over, Punjab end under", "Federal end half-way, Quetta end over", "Peshawar end under, Hyderabad end over", "Karachi end over, Punjab end under"]);
  await expect(date).toHaveText("6OctoberApplications closed");
  await expect(page.locator("#boards").getByRole("status")).toBeEmpty(); // nobody asked for these
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(page.locator(".boards-scene")).not.toBeInViewport();
  await page.clock.runFor(20_000);
  expect(await pickers(page)).toEqual(["Karachi", "Punjab"]);
});

test("two boards: pause stops every move, a picked pair plays once and stays, and play goes on to the next pair", async ({ page }) => {
  await toBoards(page);
  await show(page);
  const section = page.locator("#boards");
  const button = (name: string) => section.getByRole("button", { name });
  const picture = () => section.locator(".boards-scene, .boards-scene *").evaluateAll((all) => all.map((el) => `${getComputedStyle(el).transform} ${el.matches("select") ? "" : getComputedStyle(el).opacity}`).join());
  await expect(page.locator(".boards-scene")).toBeInViewport({ ratio: 0.5 });
  await page.clock.runFor(4200); // Karachi's marksheet is on its way
  for (const name of [t.boards.pause, t.boards.again]) {
    const size = await button(name).boundingBox();
    expect(Math.min(size?.width ?? 0, size?.height ?? 0)).toBeGreaterThanOrEqual(44);
    expect(await button(name).innerText()).toBe("");
  }
  await button(t.boards.pause).click();
  const stopped = await picture();
  await page.clock.runFor(5000);
  expect(await picture()).toBe(stopped);

  await section.getByLabel(t.boards.pick[0]).selectOption("Federal");
  expect(await pickers(page)).toEqual(["Federal", "Punjab"]); // at once, before the marksheets
  await expect(section.getByRole("status")).toHaveText("Federal: Risky. Result 9 September. Papers 30 September to 21 October. Punjab: Too late. Result 23 September. Papers from 14 October.");
  for (const again of [false, true]) {
    if (again) await button(t.boards.again).click();
    await page.clock.runFor(3000);
    expect(await race(page)).toEqual(["waiting under", "waiting under"]);
    await page.clock.runFor(25_000);
    expect(await race(page)).toEqual(["end half-way", "end under"]);
    expect(await pickers(page)).toEqual(["Federal", "Punjab"]);
  }

  await button(t.boards.play).click();
  await page.clock.runFor(3000);
  expect(await pickers(page)).toEqual(["Federal", "Quetta"]);
  await expect(section.getByRole("status")).toBeEmpty();
  await expect(button(t.boards.pause)).toBeVisible();
});

test("two boards: with reduced motion every pair gives both answers, and nothing runs off the screen or under something else", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.locator("#boards");
  await section.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: "instant" }));
  const [first, second] = [section.getByLabel(t.boards.pick[0]), section.getByLabel(t.boards.pick[1])];
  const answers = section.locator(".boards-verdict");
  const { ready, tight, late } = t.boards.verdicts;
  await expect(answers).toHaveText([ready, late]); // Karachi and Punjab
  await expect(section.getByRole("button")).toHaveCount(0); // nothing moves, so there is nothing to stop
  await expect(section.getByRole("status")).toBeEmpty();
  await first.selectOption("Quetta");
  await first.selectOption("Karachi");
  await expect(section.getByRole("status")).toContainText(`Karachi: ${ready}. Result 31 July. Papers by 11 September. Punjab: ${late}.`);
  const expected: Record<string, string> = { Quetta: ready, Karachi: ready, Hyderabad: ready, Federal: tight, Peshawar: late, Punjab: late };
  const names = Object.keys(expected);
  expect(await first.locator("option").allInnerTexts()).toEqual(names);
  const where: Record<string, string> = { [ready]: "end over", [tight]: "end half-way", [late]: "end under" };
  for (const one of names) {
    for (const other of names.filter((name) => name !== one)) {
      // the board on the other side can't be picked twice, so step aside first
      if ((await second.inputValue()) === one) await second.selectOption(names.find((n) => n !== one && n !== other) as string);
      if ((await first.inputValue()) !== one) await first.selectOption(one);
      if ((await second.inputValue()) !== other) await second.selectOption(other);
      await expect(answers, `${one} and ${other}`).toHaveText([expected[one], expected[other]]);
      expect(await race(page), `${one} and ${other}`).toEqual([where[expected[one]], where[expected[other]]]);
      // the words, the marksheet and the picker never lie over each other, or over the other student's
      const over = await section.locator(".boards-scene").evaluate((scene) => {
        const parts = [...scene.querySelectorAll('.boards-say[data-say="end"] > *, .boards-sheet, .boards-pick')].map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return { el, box: el.matches(".boards-say > *") ? range.getBoundingClientRect() : el.getBoundingClientRect() };
        });
        return parts.flatMap(({ el, box: a }, i) => parts.slice(i + 1).filter(({ box: b }) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map((other) => `${el.textContent} / ${other.el.textContent}`));
      });
      expect(over, `${one} and ${other}`).toEqual([]);
    }
  }
  const outside = await section.locator("h2, p, select, summary, .boards-sheet").evaluateAll((all) => all.filter((el) => { const b = el.getBoundingClientRect(); return b.width > 1 && (b.left < -1 || b.right > innerWidth + 1); }).map((el) => el.className));
  expect(outside).toEqual([]);
  const chat = (await launchLink(page).boundingBox()) as { x: number; y: number; width: number; height: number };
  for (const select of [first, second]) {
    const box = (await select.boundingBox()) as typeof chat;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x < chat.x + chat.width && chat.x < box.x + box.width && box.y < chat.y + chat.height && chat.y < box.y + box.height).toBe(false);
  }
});

test("the first screen has one main button; the chat button waits until it's left", async ({ page }) => {
  await page.goto("/");
  const main = page.locator(".hero").getByRole("link", { name: t.hero.start });
  const height = async (name: string) => (await page.locator(".hero").getByRole("link", { name }).boundingBox())?.height ?? 0;
  expect(await height(t.hero.start)).toBeGreaterThanOrEqual(55);
  for (const other of [t.hero.example, t.hero.dates]) {
    expect(await height(other)).toBeGreaterThanOrEqual(44);
    expect(await height(other)).toBeLessThan(await height(t.hero.start));
  }
  // white in the middle and gone at its edges: no ground or ring of its own, and at least half of the words always stays
  await expect(main).toHaveText(t.hero.start);
  await expect(main).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(main).toHaveCSS("box-shadow", "none");
  await expect(main.locator("span")).toHaveCSS("mask-image", /^linear-gradient\(rgba\(0, 0, 0, 0\.5\)/);
  await expect(main).toBeInViewport();
  const chat = page.locator(".chat-launcher");
  await expect(chat).toBeHidden();
  await leaveFirstScreen(page);
  await expect(chat).toBeVisible();
  await expect(chat).toHaveAttribute("href", "/start");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(chat).toBeHidden();
});

test("the book stands in the middle, clear of the buttons and the chat's launcher, on every screen", async ({ page, context, isMobile, baseURL }) => {
  const sizes = isMobile ? [[360, 640], [390, 844], [412, 915]] : [[1280, 600], [1366, 650], [1440, 900], [1920, 1080]];
  for (const value of ["en", "ur"]) {
    await context.addCookies([{ name: "lang", value, url: baseURL as string }]);
    await page.goto("/");
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const box = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().toJSON());
      const at = `${value} ${width}x${height}`;
      await expect.poll(async () => (await box(".hero-book-view")).top - (await box(".hero-actions")).bottom, at).toBeGreaterThanOrEqual(0); // the whole square it turns in
      await expect.poll(async () => (await box(".chat-launcher")).top - (await box(".hero-book")).bottom, at).toBeGreaterThan(0); // once it has risen into place
      const book = await box(".hero-book");
      const who = await box(".hero-for"); // who it's for: under the book, on the first screen
      expect(who.top, at).toBeGreaterThanOrEqual(book.bottom);
      expect(who.bottom, at).toBeLessThanOrEqual(height);
      expect(book.width, at).toBeGreaterThan(100);
      expect(Math.abs(book.left + book.width / 2 - width / 2), at).toBeLessThan(2);
    }
  }
});

test("the name at the page's end is whole, above the launcher, and its letters rise under the pointer", async ({ page, isMobile }) => {
  await page.goto("/");
  const name = page.locator(".close-name");
  await expect(async () => {
    await page.mouse.wheel(0, 2500);
    const [box, launcher] = [await name.boundingBox(), await page.locator(".chat-launcher").boundingBox()];
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(launcher?.y ?? 0);
    expect(box?.y).toBeGreaterThan(0);
    expect(box?.x).toBeGreaterThanOrEqual(0);
  }).toPass({ timeout: 20_000 });
  await expect(page.locator(".close")).toHaveAttribute("data-live");
  if (isMobile) return;
  await name.hover();
  const lift = () => name.locator(".close-lift").nth(2).evaluate((el) => parseFloat(el.style.translate.split(" ")[1] ?? "0"));
  await expect.poll(lift).toBeLessThan(-5);
  await page.mouse.move(10, 100);
  await expect.poll(lift).toBeGreaterThan(-1);
});

test("the book turns under the hand and leans back when let go", async ({ page }) => {
  await page.goto("/");
  const book = page.getByRole("button", { name: t.hero.book });
  const box = await book.evaluate((el) => el.getBoundingClientRect().toJSON());
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y); // the live book comes at the first move
  await expect(book).toHaveAttribute("data-live", "true", { timeout: 15_000 }); // the 3D engine loads first
  const look = () => book.locator("canvas").evaluate((el: HTMLCanvasElement) => el.toDataURL());
  let rest = "";
  await expect(async () => {
    const before = rest;
    rest = await look();
    expect(rest).toBe(before);
  }).toPass();
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 40, { steps: 6 });
  await expect(book).toHaveAttribute("data-turned");
  expect(await look()).not.toBe(rest);
  await page.mouse.up();
  await expect.poll(look).toBe(rest);
  await book.press("ArrowLeft", { delay: 300 });
  await expect(book).toHaveAttribute("data-turned");
  await expect.poll(look).toBe(rest);
});

test("the hero has its photo, the right one for the screen", async ({ page, isMobile }) => {
  await page.goto("/");
  const photo = page.locator(".hero-photo");
  await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  expect(await photo.evaluate((el: HTMLImageElement) => el.currentSrc)).toContain(isMobile ? "hero-phone" : "hero-wide");
  expect((await photo.boundingBox())?.width).toBeGreaterThanOrEqual(page.viewportSize()?.width ?? 0);
});

test("the glass objects move, answer the mouse or a tap, and rest with reduced motion", async ({ page, isMobile }) => {
  const glass = page.locator('[data-move="sweep"] img');
  const running = () => glass.evaluate((el) => el.getAnimations().map((a) => a.id || (a as CSSAnimation).animationName));
  const touch = async () => {
    const box = await page.locator('[data-move="sweep"]').boundingBox();
    if (!box) throw new Error("no object");
    const [x, y] = [Math.min(box.x + box.width / 2, 384), box.y + box.height / 2];
    if (isMobile) await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(720, 850);
      await page.mouse.move(box.x + box.width / 2, y, { steps: 4 });
    }
  };
  await page.goto("/check");
  await expect.poll(running).toEqual(["move-sweep"]);
  await page.waitForTimeout(1200); // it has arrived
  await expect(async () => {
    await touch();
    expect(await running()).toContain("play");
  }).toPass();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.waitForTimeout(1200);
  await touch();
  expect(await running()).toEqual([]);
});

// On a slow phone the scroll scenes can be ready long after the page: what is already being read must stay put.
for (const [part, look] of <[string, () => string | number][]>[
  [".columns", () => Math.round(document.querySelector(".column-bar")!.getBoundingClientRect().height)],
  [".pitch-day", () => (document.querySelector(".pitch-day") as HTMLElement).style.clipPath || "none"],
]) {
  test(`scenes that start late leave ${part} as it is on the screen`, async ({ page }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("ufuqly-intro", "1");
      const waiting: IdleRequestCallback[] = [];
      let late = false;
      window.requestIdleCallback = (run) => (late ? setTimeout(run, 0) : waiting.push(run)) as unknown as number;
      Object.assign(window, { startScenes: () => ((late = true), waiting.splice(0).forEach((run) => setTimeout(run, 0))) });
    });
    await page.goto("/");
    // the columns in the middle of the screen; the pitch scrolled to its end, where the day is fully open
    await page.locator(part).evaluate((el) => {
      const pitch = el.closest(".pitch");
      if (pitch) window.scrollTo({ top: pitch.getBoundingClientRect().bottom + scrollY - innerHeight - 4, behavior: "instant" });
      else el.scrollIntoView({ block: "center", behavior: "instant" });
    });
    await page.waitForTimeout(300);
    const before = await page.evaluate(look);
    await page.evaluate(() => (window as unknown as { startScenes(): void }).startScenes());
    const seen = new Set<string | number>();
    for (const until = Date.now() + 2500; Date.now() < until; ) seen.add(await page.evaluate(look));
    expect([...seen]).toEqual([before]);
  });
}
