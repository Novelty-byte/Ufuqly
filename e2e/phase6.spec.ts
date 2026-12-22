// /compete and /check at 390px, with the real routes. Each check asks Gemini at most twice, so few of them are
// real; the states that depend on what the web says are fed to the page as recorded steps.
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import type { CheckEvent } from "../src/core/check/report";
import { PAGE_SIZE, type CompetitionPage } from "../src/core/compete";
import { messages } from "../src/messages/en";
import { launcher } from "./chat";

process.loadEnvFile(".env.local");
const t = messages.check;

async function fitsPhone(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await page.locator("main button:visible, main a:visible, main summary:visible, main textarea:visible").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
}

/** Waits until React has taken over the page, so a tap counts. */
async function open(page: Page, path: string) {
  await page.goto(path);
  const button = page.locator("main").filter({ visible: true }).getByRole("button").first();
  await expect(button).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => button.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
}

test("/compete: the class first, tier filters, a page at a time and the NSTC route", async ({ page }) => {
  await open(page, "/compete");
  const main = page.locator("main").filter({ visible: true });
  const cards = main.getByRole("article");
  const route = main.getByRole("region", { name: messages.compete.nstc.title });
  for (const short of ["IMO", "IPhO", "IChO", "IBO"]) await expect(route).toContainText(short);
  await expect(cards).toHaveCount(PAGE_SIZE);
  await fitsPhone(page);

  await main.getByRole("button", { name: "Class 12" }).tap();
  await expect(main.getByRole("heading", { name: "Open to Class 12 now" })).toBeVisible();
  await main.getByRole("button", { name: messages.compete.more }).tap();
  await expect(cards).toHaveCount(PAGE_SIZE * 2);
  const names = await cards.getByRole("heading").allInnerTexts();
  expect(new Set(names).size).toBe(names.length);

  await main.getByRole("button", { name: "Tier S" }).tap();
  await expect(main.getByText(messages.compete.tiers.S)).toBeVisible();
  await expect.poll(async () => [...new Set(await cards.getByText(/^Tier [SABC]$/).allInnerTexts())]).toEqual(["Tier S"]);
  // NSTC is for Class 9 to 11
  await expect(main.locator("[data-group=other]")).toContainText("NSTC");
  await fitsPhone(page);
  await expect(launcher(page)).toHaveCount(0);
});

test("competitions stay behind the server: one page a request, and nothing for the public key", async ({ request }) => {
  const got = await request.get("/api/competitions?tier=A&class=11&page=0");
  const page = (await got.json()) as CompetitionPage;
  expect(page.items).toHaveLength(PAGE_SIZE);
  expect(page.more).toBe(true);
  expect((await request.get("/api/competitions?tier=X")).status()).toBe(400);
  expect((await request.get("/api/competitions?class=13")).status()).toBe(400);

  const stranger = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, { auth: { persistSession: false } });
  expect((await stranger.from("competitions").select("id")).data ?? []).toEqual([]);
  expect((await stranger.rpc("competition_list", { p_key: "not-the-key" })).error?.code).toBe("42501");
});

test("/check: the short link example is followed, called Likely scam, and copied for WhatsApp", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/check");
  await expect(page.getByText(t.example)).toHaveCount(3);
  await fitsPhone(page);
  await page.getByRole("button", { name: t.examples[1].name }).tap();
  await expect(page.locator("[data-verdict=scam]")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[data-step=links]")).toContainText("example.com");
  await expect(page.getByRole("button", { name: t.again })).toBeVisible({ timeout: 10_000 });
  await fitsPhone(page);
  await page.getByRole("button", { name: t.share.copy }).tap();
  await expect(page.getByRole("button", { name: t.share.copied })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("likely scam");
  expect(copied).not.toContain("bit.ly");
  await expect(launcher(page)).toHaveCount(0);
});

test("/check: a real programme's post is not called a scam, and a private address is refused", async ({ page }) => {
  await open(page, "/check");
  await page.getByRole("button", { name: t.examples[2].name }).tap();
  await expect(page.locator("[data-verdict]")).toBeVisible({ timeout: 20_000 });
  expect(["verified", "careful"]).toContain(await page.locator("[data-verdict]").getAttribute("data-verdict"));
  await expect(page.getByRole("link", { name: /Official page/ })).toHaveAttribute("href", /stipendiumhungaricum\.hu/);

  await page.getByRole("button", { name: t.again }).tap();
  await page.getByLabel(t.label).fill("Scholarship form for FSc students: http://192.168.1.10/apply");
  await page.getByRole("button", { name: t.submit }).tap();
  await expect(page.locator("[data-step=links]")).toContainText(t.lines.linkPrivate, { timeout: 20_000 });
  await expect(page.locator("[data-verdict=unconfirmed]")).toBeVisible({ timeout: 20_000 });
});

test("/check: a real contest's own fee isn't a warning sign", async ({ page }) => {
  await open(page, "/check");
  await page.getByLabel(t.label).fill("NSTC registration is open for Class 9 to 11. The registration fee is Rs. 1,000. Register on https://stem.edu.pk/");
  await page.getByRole("button", { name: t.submit }).tap();
  await expect(page.locator("[data-step=rules]")).toContainText("the same as in our record for NSTC", { timeout: 20_000 });
  // the NSTC's site sometimes takes longer than the 5 s we wait: then the check can't confirm it
  await expect(page.locator("[data-verdict]")).toHaveAttribute("data-verdict", /^(verified|careful|unconfirmed)$/, { timeout: 20_000 });
});

test("/check: a screenshot is read, then checked like a pasted post", async ({ page, context }) => {
  const paper = await context.newPage();
  await paper.setContent(`<body style="font:20px/1.5 sans-serif;padding:16px;width:358px">Congratulations! You are selected for the HEC scholarship. Send the processing fee of Rs 3,500 by EasyPaisa within 24 hours.</body>`);
  const picture = await paper.screenshot();
  await paper.close();
  await open(page, "/check");
  await page.locator("input[type=file]").setInputFiles({ name: "post.png", mimeType: "image/png", buffer: picture });
  await expect(page.locator("[data-verdict=scam]")).toBeVisible({ timeout: 35_000 });
  await expect(page.locator("[data-step=rules]")).toContainText("processing fee");
  await page.getByText(t.readText).tap();
  await expect(page.locator("details")).toContainText("Congratulations");
  await fitsPhone(page);
});

test("/check: warnings from the web, an unreadable picture, a check that stops, and a post that is too short", async ({ page }) => {
  const step = (id: "rules" | "records" | "links" | "search", state: "done" | "bad", text: string, url?: string): CheckEvent => ({ type: "step", step: { id, state, lines: [{ text, url }] } });
  const answers: CheckEvent[][] = [
    [
      step("rules", "done", t.lines.noSigns),
      step("records", "done", t.lines.noRecord),
      step("links", "done", t.lines.noLink),
      step("search", "bad", "HEC says agents sell fake places (hec.gov.pk)", "https://www.hec.gov.pk/"),
      { type: "report", report: { verdict: "careful", signs: [{ text: "x", share: "x" }], official: null, finished: true, warning: "Warning" } },
      { type: "explanation", text: t.explain.careful },
    ],
    [{ type: "unreadable" }],
    [step("rules", "done", t.lines.noSigns)],
  ];
  await page.route("**/api/check", (route) => route.fulfill({ contentType: "application/x-ndjson", body: (answers.shift() ?? []).map((e) => `${JSON.stringify(e)}\n`).join("") }));
  await open(page, "/check");
  const submit = page.getByRole("button", { name: t.submit });
  await submit.tap();
  await expect(page.getByText(t.empty)).toBeVisible();
  await page.getByLabel(t.label).fill("scam?");
  await submit.tap();
  await expect(page.getByText(t.tooShort)).toBeVisible();

  await page.getByLabel(t.label).fill("Free places through our agent for HEC scholars");
  await submit.tap();
  await expect(page.locator("[data-verdict=careful]")).toBeVisible();
  await fitsPhone(page);
  await submit.tap();
  await expect(page.getByText(t.unreadable)).toBeVisible();
  await submit.tap();
  await expect(page.getByText(t.failed)).toBeVisible();
});
