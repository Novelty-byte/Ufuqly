// The example plan: one tap from the landing page, no sign-in, and nothing saved.
import { expect, test } from "@playwright/test";
import { messages as en } from "../src/messages/en";
import { messages as ur } from "../src/messages/ur-roman";
import { fitsPhone, main as shown, tap } from "./page";

test("the example plan opens from the landing page as a real plan, and nothing is written", async ({ page, context }) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || /supabase|\/api\//.test(r.url())) sent.push(`${r.method()} ${r.url()}`);
  });
  await page.goto("/");
  await page.locator(".hero").getByRole("link", { name: en.landing.hero.example }).tap();
  await page.waitForURL("**/example");
  const main = shown(page).filter({ has: page.getByRole("heading", { level: 1, name: en.example.title }) });
  await expect(main.getByText(en.example.text)).toBeVisible();
  expect(await main.locator("[data-lane=now]").getByRole("article").count()).toBeGreaterThan(0);

  // a closed round is under Next cycle, whatever this board's last date would have meant for it
  await expect(main.locator("[data-lane=after]").getByRole("article")).toHaveCount(0);
  await expect(main.locator("[data-lane=after]")).toContainText(en.plan.lanes.emptyAfter);

  // two weeks later, the attested papers would come after September: everything to apply to now moves to Next cycle
  const late = main.getByRole("switch", { name: /What if my result is late/ });
  await expect(main.locator("[data-lane=next]")).not.toContainText("What if: was in Apply now");
  await tap(late);
  await expect(main.locator("[data-lane=next]")).toContainText("What if: was in Apply now");
  await expect(main.locator("[data-lane=now]")).toContainText(en.plan.lanes.emptyNow);
  await expect(main.getByRole("status").filter({ hasText: "Apply now → Next cycle" })).toContainText(/\d+ scholarships/);
  await tap(late);
  await expect(main.locator("[data-lane=now]").getByRole("article").first()).toBeVisible();

  // the board's real past dates, closed until they are asked for
  const t = en.plan.clock.past;
  const line = main.locator("details").filter({ hasText: t.label });
  await expect(line.getByText("9 September 2026")).toBeHidden();
  await line.locator("summary").tap();
  await expect(line.getByRole("heading", { name: t.title("FBISE", "hssc_part2") })).toBeVisible();
  for (const text of ["9 September 2026", t.moved(14, 2025), "23 August 2023"]) await expect(line.getByText(text)).toBeVisible();

  // no link to our own pages about a scholarship, which need the student's own plan: the official ones, and what a US college costs
  const links = main.getByRole("article").or(main.getByRole("region", { name: en.plan.soon })).getByRole("link");
  for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")))) expect(href).toMatch(/^(https?:\/\/|\/us\/\d+$)/);
  for (const name of [en.plan.share.whatsapp, en.plan.share.calendar, en.reminders.button]) await expect(main.getByText(name)).toHaveCount(0);
  await expect(main.getByRole("link", { name: en.shared.start })).toHaveAttribute("href", "/start");
  await fitsPhone(page);

  expect(sent).toEqual([]);
  expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);
});

test("Show all on the example plan opens the category's own page, for everyone", async ({ page, context }) => {
  await page.goto("/example");
  const more = page.locator("[data-lane=now]").getByRole("link", { name: /: Show all \d+$/ });
  const all = Number((await more.innerText()).match(/\d+/)?.[0]);
  await tap(more);
  await page.waitForURL("**/example/now");
  const main = shown(page);
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(`${en.plan.lanes.now.title}${all}`);
  await expect(main.getByRole("article")).toHaveCount(all);
  expect((await context.cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);
});

// Next keeps the pages a visitor left, with their switches as they were.
test("a category's page opens with the plan's switches every time, and Back keeps the visitor's own", async ({ page }) => {
  const more = () => shown(page).locator("[data-lane=next]").getByRole("link", { name: /: Show all \d+$/ });
  const open = async () => {
    const all = Number((await more().innerText()).match(/\d+/)?.[0]);
    await tap(more());
    await page.waitForURL("**/example/next*");
    await expect(shown(page).getByRole("article")).toHaveCount(all);
    return all;
  };
  await page.goto("/example");
  const onTime = await open();
  await page.goBack();
  await tap(shown(page).getByRole("switch", { name: /What if my result is late/ }));
  expect(await open()).toBeGreaterThan(onTime);
  // switched off here, then on to another page and Back: still off
  await tap(shown(page).getByRole("button", { name: /What if my result is late/ }));
  await expect(shown(page).getByRole("article")).toHaveCount(onTime);
  await tap(shown(page).getByRole("link", { name: en.example.title }));
  await page.waitForURL("**/example");
  await page.goBack();
  await expect(shown(page).getByRole("article")).toHaveCount(onTime);
});

// What makes it quick: no visitor waits for the database or for scripts. A stopwatch here would time the computer the tests run on.
test("the example plan is already in the page's first HTML, in both languages", async ({ request }) => {
  for (const [lang, messages] of [["en", en], ["ur", ur]] as const) {
    const html = await (await request.get("/example", { headers: { cookie: `lang=${lang}` } })).text();
    expect(html).toContain(messages.example.text);
    expect(html).toContain(messages.plan.clock.past.label);
    expect(html.match(/<article/g)?.length).toBeGreaterThan(5);
  }
});
