// Saving a plan to a Google account, at 390px. Google itself can't be part of a test, so these accounts are made by the
// server, look like Google's, and are put where /auth/callback leaves a sign-in that has just come back.
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { facts, makePlan } from "./chat";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });
const site = process.env.E2E_URL ?? "http://localhost:3100";
const t = messages.google;
const users: string[] = [];
const main = (page: Page) => page.locator("main").filter({ visible: true });
const planOf = async (id: string) => (await db.from("plans").select("items, share_token").eq("profile_id", id).maybeSingle()).data;

async function tap(target: ReturnType<Page["getByRole"]>) {
  await expect.poll(() => target.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 20_000 }).toBe(true);
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await target.tap();
}

/** An account like the ones Google sign-in makes, with its session under this cookie name (null: the site's own). */
async function googleAccount(name: string | null) {
  const email = `e2e-google-${crypto.randomUUID()}@ufuqly.example.com`;
  const made = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: { provider: "google", providers: ["google"] } });
  const id = made.data.user!.id;
  users.push(id);
  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  const jar = new Map<string, string>();
  const own = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, {
    cookieOptions: name ? { name } : undefined,
    cookies: { getAll: () => [...jar].map(([n, value]) => ({ name: n, value })), setAll: (all) => all.forEach((c) => jar.set(c.name, c.value)) },
  });
  expect((await own.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties!.hashed_token })).error).toBeNull();
  // the emailed link made it an email account
  await db.auth.admin.updateUserById(id, { app_metadata: { provider: "google", providers: ["google"] } });
  expect((await own.auth.refreshSession()).error).toBeNull();
  return { id, cookies: [...jar].map(([n, value]) => ({ name: n, value, url: site })) };
}

/** A phone with a Class 12 plan, whose student has just signed in with a Google account that has a "finished" one. */
async function twoPlans(browser: Browser) {
  const made = await makePlan(browser, facts);
  const here = made.path.split("/").pop()!;
  users.push(here);
  const google = await googleAccount("ufuqly-google");
  const { data: profile } = await db.from("profiles").select("*").eq("id", here).single();
  const { data: plan } = await db.from("plans").select("items, result_estimate").eq("profile_id", here).single();
  expect((await db.from("profiles").insert({ ...profile, id: google.id, stage: "finished" })).error).toBeNull();
  expect((await db.from("plans").insert({ profile_id: google.id, items: plan!.items.slice(0, 2), result_estimate: plan!.result_estimate })).error).toBeNull();
  const context = await browser.newContext({ storageState: made.state });
  await context.addCookies(google.cookies);
  const page = await context.newPage();
  await page.goto("/plan/choose");
  await expect(page.getByRole("heading", { name: t.choose.title })).toBeVisible();
  return { page, here, google: google.id };
}

test.afterAll(async () => {
  for (const id of users) await db.auth.admin.deleteUser(id);
});

test("the button goes to Google, and changing your mind changes nothing", async ({ browser }) => {
  const made = await makePlan(browser, facts);
  users.push(made.path.split("/").pop()!);
  const page = await (await browser.newContext({ storageState: made.state })).newPage();
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ contentType: "text/html", body: "Google" }));
  await page.goto(made.path);
  await tap(main(page).getByRole("button", { name: t.save }));
  await page.waitForURL("https://accounts.google.com/**");
  expect(new URL(page.url()).searchParams.get("prompt")).toBe("select_account");

  await page.goto("/auth/callback?from=plan&error=access_denied");
  await expect(page).toHaveURL(made.path);
  await expect(main(page).getByRole("button", { name: t.save })).toBeEnabled();
  await page.goto("/auth/callback?from=plan&code=00000000-0000-0000-0000-000000000000"); // a code this browser never asked for
  await expect(page).toHaveURL(`${made.path}?google=failed`);
  await expect(main(page).getByText(t.failed)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("/start offers the saved plan, and says when Google has none", async ({ page }) => {
  await page.goto("/start");
  await expect(main(page).getByRole("button", { name: t.open })).toBeVisible();
  await page.goto("/start?google=none");
  await expect(main(page).getByText(t.none)).toBeVisible();
  await page.goto("/auth/callback?from=start&error=server_error&error_code=unexpected_failure");
  await expect(page).toHaveURL("/start?google=failed");
  await expect(main(page).getByText(t.failed)).toBeVisible();
  await page.goto("/plan/choose"); // nothing to choose
  await expect(page).toHaveURL("/start");
});

test("two plans: left as they are, both stay", async ({ browser }) => {
  const { page, here, google } = await twoPlans(browser);
  await expect(main(page).getByText("Finished Class 12, Pre-Medical")).toBeVisible();
  await expect(main(page).getByText("Class 12 (2nd Year), Pre-Medical")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await tap(page.getByRole("button", { name: t.choose.cancel }));
  await expect(page).toHaveURL(`/plan/${here}`);
  expect(await planOf(here)).not.toBeNull();
  expect(await planOf(google)).not.toBeNull();
  await page.goto("/plan/choose"); // it is over
  await expect(page).toHaveURL(`/plan/${here}`);
});

test("two plans: the one in Google is kept, then sign out", async ({ browser }) => {
  const { page, here, google } = await twoPlans(browser);
  const { data: competition } = await db.from("competitions").select("id").eq("verified", true).eq("is_sample", false).limit(1).single();
  await db.from("saved_items").insert({ user_id: here, entity_type: "competition", entity_id: competition!.id });
  await tap(main(page).getByRole("button", { name: /Keep this plan: In your Google account/ }));
  await expect(page).toHaveURL(`/plan/${google}`);
  await expect(main(page).getByText(/^Saved to e•••@/)).toBeVisible();
  expect((await planOf(google))!.items).toHaveLength(2);
  expect(await planOf(here)).toBeNull();
  expect((await db.from("saved_items").select("entity_id").eq("user_id", google)).data).toHaveLength(1);
  await page.goto(`/plan/${here}`); // the old address
  await expect(page).toHaveURL(`/plan/${google}`);

  await page.goto("/settings");
  await tap(main(page).getByRole("button", { name: t.signOut }));
  await expect(page.getByRole("heading", { name: t.out })).toBeVisible();
  await page.goto(`/plan/${google}`);
  await expect(page.getByRole("heading", { name: messages.plan.missing })).toBeVisible();
  expect(await planOf(google)).not.toBeNull();
});

test("two plans: the one on this device is kept", async ({ browser }) => {
  const { page, here, google } = await twoPlans(browser);
  const before = await planOf(here);
  await tap(main(page).getByRole("button", { name: /Keep this plan: On this device/ }));
  await expect(page).toHaveURL(`/plan/${google}`);
  expect(await planOf(google)).toEqual(before); // the shared link too
  expect(await planOf(here)).toBeNull();

  await page.goto("/settings");
  await tap(main(page).getByRole("button", { name: messages.settings.data.button }));
  await tap(main(page).getByRole("button", { name: messages.settings.data.confirm }));
  await expect(page.getByRole("heading", { name: messages.settings.data.done })).toBeVisible();
  expect((await db.auth.admin.getUserById(google)).data.user).toBeNull();
});
