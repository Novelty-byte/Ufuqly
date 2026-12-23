import { createServerClient } from "@supabase/ssr";
import { expect, test } from "@playwright/test";
import { chatPage, chips, fakeTurns, launcher, panel, textBox } from "./chat";

process.loadEnvFile(".env.local");

/** The chip to tap for each question, if Gemini didn't already get the answer from the typed message. */
const ANSWERS: Record<string, string[]> = {
  intro: ["Ask me step by step"],
  birthYear: ["2008"],
  board: ["FBISE"],
  group: ["Pre-Medical"],
  stage: ["Class 12 (2nd Year)"],
  marks: ["I don't know"],
  countries: ["United Kingdom", "Türkiye", "Done"],
  fields: ["Medicine and health", "Done"],
  budget: ["PKR 1 to 5 lakh a year"],
  english: ["IELTS 6.5"],
};

test("chat to plan: a tap opens the chat, chatting creates a real profiles row, and Looks right opens the plan", async ({ page, context }) => {
  await page.goto("/");
  await launcher(page).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
  await expect(textBox(page)).toBeFocused();

  // a typed message, read by Gemini (or, if it is slow, the chat falls back to chips)
  await textBox(page).fill("I'm in FBISE pre-med, 2nd year, got 88% in Part I");
  await page.getByRole("button", { name: "Send" }).tap();
  const typing = page.getByText("Ufuqly is typing");
  await expect(typing).toBeVisible();

  for (let i = 0; i < 14; i++) {
    await expect(typing).toBeHidden({ timeout: 25_000 });
    const question = (await chips(page).getAttribute("data-question")) ?? "";
    if (question === "summary") break;
    for (const label of ANSWERS[question]) await chips(page).getByRole("button", { name: label, exact: true }).tap();
  }
  await expect(page.getByRole("button", { name: /^Board FBISE/ })).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).tap();
  await page.waitForURL(/\/plan\/[0-9a-f-]{36}$/, { timeout: 25_000 });
  await expect(page.getByRole("heading", { name: "Your board result is expected around" })).toBeVisible();
  for (const lane of ["Apply now", "After your result", "Next cycle"]) await expect(page.getByRole("heading", { name: lane })).toBeVisible();
  expect(await page.getByRole("article").count()).toBeGreaterThan(3);

  // read the row back with the student's own session, then remove it
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
  const cookies = await context.cookies();
  const db = createServerClient(url, key, { cookies: { getAll: () => cookies, setAll: () => {} } });
  const id = page.url().split("/").at(-1) as string;
  const { data, error } = await db.from("profiles").select("*").eq("id", id).single();
  expect(error).toBeNull();
  console.log("profiles row:", JSON.stringify({ ...data, id: "(uuid)" }));
  expect(data).toMatchObject({
    board: "FBISE",
    student_group: "pre_medical",
    stage: "class_12",
    marks_basis: "part1",
    is_pakistani: true,
    birth_year: 2008,
    budget_pkr: 100_000,
    countries: ["UK", "Türkiye"],
    fields: ["medicine"],
    tests: { ielts: 6.5 },
    email: null,
  });

  // nobody else can read it
  const stranger = createServerClient(url, key, { cookies: { getAll: () => [], setAll: () => {} } });
  expect((await stranger.from("profiles").select("id")).data ?? []).toEqual([]);
  expect((await db.from("profiles").delete().eq("id", id)).error).toBeNull();
});

test("a plan address that isn't the student's own shows nothing", async ({ page }) => {
  await page.goto("/plan/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "This plan isn't on this device" })).toBeVisible();
});

test("/start is the chat on the whole screen under the header, and everything in it is big enough to tap", async ({ page }) => {
  await page.goto("/start");
  expect(await chatPage(page).boundingBox()).toEqual({ x: 0, y: 64, width: 390, height: 844 - 64 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plan with Ufuqly");
  await expect(launcher(page)).toHaveCount(0);
  await expect(textBox(page)).not.toBeFocused(); // the keyboard would cover the first question
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([390, 844]);
  for (const target of await chatPage(page).locator("button, textarea").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole("log")).toHaveAttribute("data-lenis-prevent", "true");
});

test("the panel fits the phone, everything in it is big enough to tap, and it leads to the full chat page", async ({ page }) => {
  await page.goto("/");
  await launcher(page).tap();
  await expect(page.locator("[data-phase]")).toHaveAttribute("data-phase", "open");
  const box = await page.locator("[data-phase]").boundingBox();
  expect(box?.width).toBe(374); // 8px each side
  expect(box?.height).toBeGreaterThan(844 * 0.85);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await panel(page).locator("a, button, textarea").all()) {
    expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
  }
  await panel(page).getByRole("link", { name: "Open the full chat page" }).tap();
  await expect(chatPage(page)).toBeVisible();
});

test("shows the app's own card for a record, with its official link", async ({ page }) => {
  const record = {
    kind: "scholarship",
    id: "fixture-1",
    name: "Fixture Alpha Scholarship",
    provider: "Fixture Foundation",
    country: "UK",
    level: "bachelors",
    coverage: { tuition: "yes", stipend: "yes", flights: "partly", housing: "not_stated" },
    deadline: null,
    deadlineVaries: true,
    resultRule: "provisional_ok",
    minPct: 70,
    ageMax: null,
    groupsAllowed: null,
    fieldsOfStudy: null,
    testsNeeded: null,
    officialUrl: "https://alpha.example.org/",
    freeToApply: true,
    lastChecked: "2026-12-01",
  };
  await fakeTurns(page, { reply: "It covers tuition and a living stipend. See https://alpha.example.org/a-very-long-address/that-has-to-wrap/scholarships.", records: [record] });
  await page.goto("/start");
  await textBox(page).fill("what does the fixture alpha scholarship cover?");
  await page.keyboard.press("Enter");
  const card = page.getByRole("article");
  await expect(card).toContainText("tuition and living stipend");
  await expect(card).toContainText("Each university sets its own deadline.");
  await expect(card.getByRole("link", { name: "Open the official page" })).toHaveAttribute("href", "https://alpha.example.org/");
  // the long link in the reply wraps instead of running out of the panel
  expect(await page.getByRole("log").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test("countries: up to 5 picks, sent together", async ({ page }) => {
  const names = ["United States", "United Kingdom", "Türkiye", "China", "Germany", "Japan"];
  const question = { id: "countries", text: "Which countries?", chips: [...names, "Anywhere"].map((label) => ({ value: label === "Anywhere" ? "anywhere" : label, label })), multi: true, max: 5 };
  const sent: unknown[] = [];
  await fakeTurns(page, async (route) => {
    sent.push(route.request().postDataJSON().input);
    await route.fulfill({ json: { state: null, reply: "", question, records: [], complete: false } });
  });
  await page.goto("/start");
  await chips(page).getByRole("button", { name: "Ask me step by step" }).tap();
  for (const name of names.slice(0, 5)) await chips(page).getByRole("button", { name }).tap();
  await expect(chips(page).getByRole("button", { name: "Japan" })).toBeDisabled();
  await expect(chips(page).getByRole("button", { name: "Anywhere" })).toBeEnabled();
  await expect(page.getByText("Which countries?").last()).toBeInViewport({ ratio: 1 });
  await chips(page).getByRole("button", { name: "Done" }).tap();
  await expect.poll(() => sent.at(-1)).toEqual({ type: "chip", question: "countries", value: names.slice(0, 5) });
});

test("a failed message can be sent again, and the chat survives a reload", async ({ page }) => {
  let fail = true;
  await fakeTurns(page, async (route) => {
    if (fail) return route.fulfill({ status: 503, json: { error: "unavailable" } });
    await route.fulfill({ json: { state: null, reply: "Got it.", question: { id: "birthYear", text: "What year were you born?", chips: [{ value: "2008", label: "2008" }], multi: false }, records: [], complete: false } });
  });
  await page.goto("/start");
  await textBox(page).fill("hello there");
  await page.getByRole("button", { name: "Send", exact: true }).tap();
  await expect(page.getByText("Something went wrong. Please try again.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("hello there")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Send again" }).tap();
  await expect(page.getByText("What year were you born?")).toBeVisible();
  await expect(page.getByText("hello there")).toHaveCount(1);
});
