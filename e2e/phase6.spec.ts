// /compete and /check at 390px, with the real routes. Each check asks Gemini at most twice, so few of them are
// real; the states that depend on what the web says are fed to the page as recorded steps.
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import type { CheckEvent } from "../src/core/check/report";
import { PAGE_SIZE, type CompetitionPage } from "../src/core/compete";
import { HOURLY } from "../src/lib/limit";
import { messages } from "../src/messages/en";
import { fitsPhone, main as shown, ready, tap } from "./page";

process.loadEnvFile(".env.local");
const t = messages.check;

test("/compete: the class first, tier filters, a page at a time and the NSTC route", async ({ page }) => {
  await page.goto("/compete");
  const main = shown(page);
  const cards = main.getByRole("article");
  const route = main.getByRole("region", { name: messages.compete.nstc.title });
  for (const short of ["IMO", "IPhO", "IChO", "IBO"]) await expect(route).toContainText(short);
  await expect(cards).toHaveCount(PAGE_SIZE);
  await fitsPhone(page);

  await tap(main.getByRole("button", { name: "Class 12" }));
  await expect(main.getByRole("heading", { name: "Open to Class 12 now" })).toBeVisible();
  await tap(main.getByRole("button", { name: messages.compete.more }));
  await expect(cards).toHaveCount(PAGE_SIZE * 2);
  const names = await cards.getByRole("heading").allInnerTexts();
  expect(new Set(names).size).toBe(names.length);

  await tap(main.getByRole("button", { name: "Tier S" }));
  await expect(main.getByText(messages.compete.tiers.S)).toBeVisible();
  await expect.poll(async () => [...new Set(await cards.getByText(/^Tier [SABC]$/).allInnerTexts())]).toEqual(["Tier S"]);
  // NSTC is for Class 9 to 11
  await expect(main.locator("[data-group=other]")).toContainText("NSTC");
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
  await page.goto("/check");
  await fitsPhone(page);
  await tap(page.getByRole("button", { name: t.examples[1].name }));
  await expect(page.locator("[data-verdict=scam]")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("[data-step=links]")).toContainText("example.com");
  await expect(page.getByRole("button", { name: t.again })).toBeVisible({ timeout: 10_000 });
  await fitsPhone(page);
  await page.getByRole("button", { name: t.share.copy }).tap();
  await expect(page.getByRole("button", { name: t.share.copied })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("likely scam");
  expect(copied).not.toContain("bit.ly");
});

test("/check: a screenshot is read, then checked like a pasted post", async ({ page, context }) => {
  const paper = await context.newPage();
  await paper.setContent(`<body style="font:20px/1.5 sans-serif;padding:16px;width:358px">Congratulations! You are selected for the HEC scholarship. Send the processing fee of Rs 3,500 by EasyPaisa within 24 hours.</body>`);
  const picture = await paper.screenshot();
  await paper.close();
  await page.goto("/check");
  await ready(page.locator("input[type=file]"));
  await page.locator("input[type=file]").setInputFiles({ name: "post.png", mimeType: "image/png", buffer: picture });
  await expect(page.locator("[data-verdict=scam]")).toBeVisible({ timeout: 35_000 });
  await expect(page.locator("[data-step=rules]")).toContainText("processing fee");
  await page.getByText(t.readText).tap();
  await expect(page.locator("details")).toContainText("Congratulations");
  await fitsPhone(page);
});

test("/check: leaving during a check ends it, and the post is still there on the way back", async ({ page }) => {
  await page.route("**/api/check", () => {}); // never answers
  await page.goto("/check");
  await tap(page.getByRole("button", { name: t.examples[0].name }));
  await expect(page.getByRole("button", { name: t.checking })).toBeDisabled();
  await page.locator('a[href="/compete"]').filter({ visible: true }).first().click();
  await page.waitForURL("**/compete");
  await page.goBack();
  await page.waitForURL("**/check");
  await expect(shown(page).getByRole("button", { name: t.submit, exact: true })).toBeEnabled();
  await expect(shown(page).getByRole("status")).toHaveCount(0);
  await expect(shown(page).getByRole("textbox")).toHaveValue(t.examples[0].text);
});

test("one connection's checks and typed messages end at the hour's limit, and both pages say so", async ({ page, request }) => {
  const [url, anon, p_key] = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, process.env.SERVER_RECORDS_KEY] as string[];
  const db = createClient(url, anon, { auth: { persistSession: false } });
  const ip = `203.0.113.${Date.now() % 250}`; // an address kept for examples
  const p_who = createHmac("sha256", p_key).update(ip).digest("base64url");
  const use = (what: "check" | "chat") => Promise.all(Array.from({ length: HOURLY[what] }, () => db.rpc("count_request", { p_key, p_what: what, p_who })));
  expect((await db.rpc("count_request", { p_key: "wrong", p_what: "check", p_who })).error).not.toBeNull();
  await Promise.all([use("check"), use("chat")]);
  const headers = { "x-forwarded-for": ip };
  const send = (path: string, data: object) => request.post(path, { headers, data });
  expect((await send("/api/check", { text: t.examples[0].text })).status()).toBe(429);
  const [typed, tapped] = [{ type: "text", text: "hello" }, { type: "chip", question: "intro", value: "step_by_step" }];
  expect((await send("/api/chat/turn", { state: null, input: typed })).status()).toBe(429);
  expect((await send("/api/chat/turn", { state: null, input: tapped })).status()).toBe(200);

  await page.setExtraHTTPHeaders(headers);
  await page.goto("/check");
  await tap(page.getByRole("button", { name: t.examples[0].name }));
  await expect(page.getByRole("alert").filter({ hasText: t.tooMany })).toBeVisible();
  await page.goto("/start");
  await page.getByRole("textbox").fill("hello");
  await page.getByRole("button", { name: messages.chat.window.send, exact: true }).tap();
  await expect(page.getByText(messages.chat.window.limited)).toBeVisible();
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
  await page.goto("/check");
  const submit = page.getByRole("button", { name: t.submit });
  await tap(submit);
  await expect(page.getByText(t.empty)).toBeVisible();
  await page.getByLabel(t.label).fill("scam?");
  await submit.tap();
  await expect(page.getByText(t.tooShort)).toBeVisible();

  await page.getByLabel(t.label).fill("Free places through our agent for HEC scholars");
  await submit.tap();
  await expect(page.locator("[data-verdict=careful]")).toBeVisible();
  await submit.tap();
  await expect(page.getByText(t.unreadable)).toBeVisible();
  await submit.tap();
  await expect(page.getByText(t.failed)).toBeVisible();
});
