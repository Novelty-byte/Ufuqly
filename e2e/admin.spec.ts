// /admin at 390px with real sessions. The sessions are made by the server, so no email is sent. The test admin's
// address is on the test server's ADMIN_EMAILS only (playwright.config.ts); a deployed site refuses it.
// Every row it writes is named "E2E Admin" and removed at the end.
import { readFileSync } from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { formatDate } from "../src/core/chat/format";
import { addDays, karachiToday } from "../src/core/dates";
import { messages } from "../src/messages/en";
import { TEST_ADMIN } from "../playwright.config";
import { launcher } from "./chat";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });
const t = messages.admin;
const deployed = Boolean(process.env.E2E_URL);
const soon = addDays(karachiToday(), 60);
const later = addDays(karachiToday(), 75);

type Cookies = Parameters<BrowserContext["addCookies"]>[0];
const users: string[] = [];
let admin: Cookies, unlisted: Cookies, student: Cookies;

/** Signs a user in with a link the server makes for itself. */
async function session(email: string, role?: string): Promise<Cookies> {
  const made = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: role ? { role } : {} });
  if (!made.data.user) throw new Error(`test user: ${made.error?.code}`);
  users.push(made.data.user.id);
  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  const jar = new Map<string, string>();
  const own = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (all) => all.forEach((c) => jar.set(c.name, c.value)) },
  });
  const { error } = await own.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties?.hashed_token as string });
  if (error) throw new Error(`test session: ${error.code}`);
  return [...jar].map(([name, value]) => ({ name, value, url: process.env.E2E_URL ?? "http://localhost:3100" }));
}

const scholarship = (name: string) => ({
  name, provider: "E2E Admin University", country: "Testland", level: "masters", deadline: soon, deadline_varies: false, result_rule: "final_required",
  coverage: { tuition: "yes", stipend: "not_stated", housing: "not_stated", flights: "not_stated", insurance: "not_stated", app_fee: "not_stated" },
  official_url: "https://e2e-admin.example.com/award",
});
const live = (name: string) => ({ ...scholarship(name), match_key: `e2e admin|${name.toLowerCase()}`, last_checked: karachiToday(), verified: true });
async function insert(table: string, row: object): Promise<string> {
  const { data, error } = await db.from(table).insert(row).select("id").single();
  if (error) throw new Error(`${table}: ${error.message}`);
  return String(data.id);
}
const queued = (name: string, change_type: string, extracted: object, live_record_id: string | null = null) =>
  insert("review_queue", { kind: "scholarship", change_type, extracted_json: extracted, source_url: "https://e2e-admin.example.com/award", raw_markdown: `${name}\n<b>Deadline</b>`, match_key: `e2e admin|${name.toLowerCase()}`, content_hash: "e2e", live_record_id });
const one = async (table: string, id: string) => (await db.from(table).select("*").eq("id", id).single()).data as Record<string, unknown>;
const logged = async (rowId: string) => (await db.from("admin_log").select("admin, action, at").eq("row_id", rowId).order("at")).data ?? [];

async function removeRows() {
  await db.from("review_queue").delete().like("match_key", "e2e admin%");
  await db.from("scholarships").delete().like("name", "E2E Admin%");
  await db.from("competitions").delete().like("name", "E2E Admin%");
  await db.from("board_date_finds").delete().eq("label", "E2E Admin Boards");
  await db.from("board_result_history").delete().in("board", ["E2E Admin Board", "E2E Admin Board 2"]);
  await db.from("admin_log").delete().eq("admin", TEST_ADMIN);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main h1")).toBeVisible({ timeout: 20_000 });
  const field = page.locator("main form button").first();
  if (await field.count()) await expect.poll(() => field.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
}

async function fitsPhone(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const target of await page.locator("header a:visible, header button:visible, main button:visible, main a:visible, main summary:visible, main input:visible, main select:visible").all()) {
    expect(Math.round((await target.boundingBox())?.height ?? 0), await target.evaluate((el) => el.outerHTML.slice(0, 120))).toBeGreaterThanOrEqual(44);
  }
  await expect(launcher(page)).toHaveCount(0);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((u) => /^e2e-[a-z]+@ufuqly\.example\.com$/.test(u.email ?? ""))) await db.auth.admin.deleteUser(u.id);
  await removeRows();
  admin = await session(TEST_ADMIN, "admin");
  unlisted = await session("e2e-unlisted@ufuqly.example.com", "admin");
  student = await session("e2e-student@ufuqly.example.com");
});
test.afterAll(async () => {
  await removeRows();
  for (const id of users) await db.auth.admin.deleteUser(id);
});

test("everyone else is sent to the sign-in page, and the sign-in form says the same to any address", async ({ page, context }) => {
  for (const cookies of [[], student, unlisted]) {
    await context.clearCookies();
    if (cookies.length) await context.addCookies(cookies);
    for (const path of ["/admin", "/admin/records", "/admin/boards", "/admin/spot-check", "/admin/records/scholarship/new"]) {
      const got = await page.request.get(path, { maxRedirects: 0 });
      expect([got.status(), got.headers().location], path).toEqual([307, expect.stringMatching(/\/admin\/login$/)]);
    }
    expect((await page.request.post("/admin/records", { data: "x" })).status()).toBe(403);
  }
  await open(page, "/admin/login");
  await fitsPhone(page);
  await page.getByLabel(t.login.email).fill("not-an-admin@ufuqly.example.com");
  await page.getByRole("button", { name: t.login.send }).tap();
  await expect(page.getByText(t.login.sent)).toBeVisible();
  await page.goto("/admin/auth?code=not-a-code");
  await expect(page.getByText(t.login.errors.link)).toBeVisible();
});

test("every admin action refuses anyone who isn't an admin, even past the proxy", async ({ request }) => {
  test.skip(deployed, "the actions' ids come from the local build");
  const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")) as { node: Record<string, { exportedName?: string; filename?: string }> };
  const ids = Object.entries(manifest.node).filter(([, a]) => a.filename?.replaceAll("\\", "/").endsWith("app/admin/actions.ts") && !["sendLink", "signOut"].includes(a.exportedName ?? ""));
  expect(ids.map(([, a]) => a.exportedName).sort()).toEqual(["approveItem", "markRecheck", "rejectItem", "reviewFind", "saveBoard", "saveRecord", "skipItem", "spotCheck"]);
  const target = await insert("scholarships", live("E2E Admin Refused"));
  const find = await insert("board_date_finds", { label: "E2E Admin Boards", boards: ["E2E Admin Board"], exam: "hssc_part2", year: 2027, result_date: "2027-09-01", quote: "x", source_url: "https://e2e-admin.example.com/news" });
  // The sign-in page is open to all and carries the same actions, so the proxy lets these through.
  const call = async (id: string, cookies: Cookies, row = target) => {
    // As React sends it: the form's fields, then the arguments that point to them.
    const form = new FormData();
    for (const [k, v] of Object.entries({ kind: "scholarship", id: row, queue: row, result: "mismatch", note: "x", board: "none", approve: "yes" })) form.append(`_1_${k}`, v);
    form.append("0", '[null,"$K1"]');
    const got = await request.post("/admin/login", { multipart: form, headers: { "Next-Action": id, Accept: "text/x-component", Origin: "http://localhost:3100", Cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") } });
    return `${got.status()} ${await got.text()}`;
  };
  for (const [id, { exportedName }] of ids) {
    for (const cookies of [[], student, unlisted]) expect(await call(id, cookies, exportedName === "reviewFind" ? find : target), exportedName).toMatch(/^200 [^]*"error":"refused"/);
  }
  expect((await one("scholarships", target)).needs_recheck).toBe(false);
  expect((await one("board_date_finds", find)).status).toBe("pending");
  // The same call as an admin gets through, so the refusals above are real ones.
  const recheck = ids.find(([, a]) => a.exportedName === "markRecheck")?.[0] as string;
  await call(recheck, admin);
  expect((await one("scholarships", target)).needs_recheck).toBe(true);
});

test("the review queue: a change is highlighted and approved, a new one is edited first, a duplicate is merged", async ({ page, context }) => {
  test.skip(deployed);
  await context.addCookies(admin);
  const changedLive = await insert("scholarships", live("E2E Admin Changed"));
  const changed = await queued("E2E Admin Changed", "changed", { ...scholarship("E2E Admin Changed"), deadline: later }, changedLive);
  const fresh = await queued("E2E Admin New", "new", { ...scholarship("E2E Admin New"), result_rule: null, official_url: "https://e2e-admin.example.org/award" });
  const twin = await queued("E2E Admin Changed Award 2", "possible_duplicate", { ...scholarship("E2E Admin Changed Award 2"), deadline: later }, changedLive);

  await open(page, "/admin");
  await fitsPhone(page);
  await page.screenshot({ path: "test-results/admin-queue.png", fullPage: true });
  await page.getByRole("link", { name: /E2E Admin Changed Changed|Changed.*E2E Admin Changed e2e/ }).first().tap();
  await expect(page).toHaveURL(new RegExp(`/admin/review/(${changed}|${twin})`));

  await open(page, `/admin/review/${changed}`);
  await expect(page.locator("[data-changed]")).toHaveCount(1);
  await expect(page.getByText(t.review.now(formatDate(soon)))).toBeVisible();
  await expect(page.getByText("<b>Deadline</b>")).toBeVisible();
  await fitsPhone(page);
  await page.screenshot({ path: "test-results/admin-review.png", fullPage: true });
  await page.getByRole("button", { name: t.review.approve, exact: true }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.approved);
  expect(await one("scholarships", changedLive)).toMatchObject({ deadline: later, verified: true, checked_by: TEST_ADMIN, last_checked: karachiToday(), needs_recheck: false });
  expect(await one("review_queue", changed)).toMatchObject({ status: "approved", reviewer: TEST_ADMIN, live_record_id: changedLive });
  expect(await logged(changedLive)).toMatchObject([{ admin: TEST_ADMIN, action: "approve" }]);

  await open(page, `/admin/review/${fresh}`);
  await expect(page.getByText(t.review.warnings.no_rule)).toBeVisible();
  await expect(page.getByText(t.review.warnings.not_official, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: t.review.approve, exact: true }).tap();
  await expect(page.getByText(t.fieldErrors.required)).toBeVisible();
  await page.getByLabel(t.fields.result_rule).selectOption("part1_ok");
  await page.getByLabel(t.fields.notes).fill("Line one\nline two");
  await page.getByRole("button", { name: t.review.editApprove }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.approved);
  const added = (await one("review_queue", fresh)).live_record_id as string;
  expect(await one("scholarships", added)).toMatchObject({ name: "E2E Admin New", result_rule: "part1_ok", notes: "Line one\nline two", verified: true });
  expect(await logged(added)).toMatchObject([{ action: "edit_approve" }]);

  await open(page, `/admin/review/${twin}`);
  await page.getByRole("link", { name: t.review.isNew }).tap();
  await expect(page).toHaveURL(/as=new/);
  await page.getByRole("link", { name: t.review.merge("E2E Admin Changed") }).tap();
  await expect(page).not.toHaveURL(/as=new/);
  await expect(page.locator("[data-changed]")).toHaveCount(1); // only its name still differs
  await page.getByRole("button", { name: t.review.approve, exact: true }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.approved);
  expect((await one("scholarships", changedLive)).name).toBe("E2E Admin Changed Award 2");
  expect((await db.from("scholarships").select("id").like("name", "E2E Admin%")).data).toHaveLength(3);
  // Approving it twice is refused.
  await open(page, `/admin/review/${twin}`);
  await expect(page.getByText(t.queue.gone)).toBeVisible();
});

test("the review queue: a rejection needs a reason, and a skipped item stays", async ({ page, context }) => {
  test.skip(deployed);
  await context.addCookies(admin);
  const item = await queued("E2E Admin Reject", "new", scholarship("E2E Admin Reject"));
  await open(page, `/admin/review/${item}`);
  await page.getByRole("button", { name: t.review.skip }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.skipped);
  expect(await one("review_queue", item)).toMatchObject({ status: "skipped" });
  await open(page, `/admin/review/${item}`);
  await page.getByRole("button", { name: t.review.reject, exact: true }).tap();
  await page.getByRole("button", { name: t.review.rejectConfirm }).tap();
  await expect(page.getByText(t.errors.reason)).toBeVisible();
  await page.getByLabel(t.review.reason).fill("Not for our students");
  await page.getByRole("button", { name: t.review.rejectConfirm }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.rejected);
  expect(await one("review_queue", item)).toMatchObject({ status: "rejected", reject_reason: "Not for our students", reviewer: TEST_ADMIN });
  expect((await logged(item)).map((l) => l.action)).toEqual(["skip", "reject"]);
});

test("records are added, edited and marked, and a spot-check mismatch flags the record", async ({ page, context }) => {
  test.skip(deployed);
  await context.addCookies(admin);
  await open(page, "/admin/records/competition/new");
  await fitsPhone(page);
  const fill = (name: string, value: string) => page.getByLabel(t.fields[name], { exact: true }).fill(value);
  await fill("name", "E2E Admin Contest");
  await fill("country", "Testland");
  await fill("deadline", addDays(karachiToday(), -3));
  await fill("official_url", "https://e2e-admin.example.com/contest");
  await page.getByLabel(t.fields.tier, { exact: true }).selectOption("C");
  await page.getByLabel(t.fields.mode, { exact: true }).selectOption("online");
  await page.getByRole("button", { name: t.records.addButton }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.saved);
  const { data } = await db.from("competitions").select("id, needs_recheck").eq("name", "E2E Admin Contest").single();
  expect(data?.needs_recheck).toBe(false); // its deadline has passed, but it was checked just now

  await page.getByRole("searchbox").fill("e2e contest");
  await page.getByRole("button", { name: t.records.searchButton }).tap();
  await expect(page.locator("main li")).toHaveCount(1);
  await expect(page.locator("main li")).not.toContainText(t.records.needsRecheck);
  await fitsPhone(page);
  await page.getByRole("link", { name: "E2E Admin Contest" }).tap();
  await expect(page).toHaveURL(new RegExp(String(data?.id)));
  await open(page, `/admin/records/competition/${data?.id}`);
  await fill("deadline", soon);
  await page.getByRole("button", { name: t.records.save }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.saved);
  expect(await one("competitions", String(data?.id))).toMatchObject({ deadline: soon, needs_recheck: false });
  expect((await logged(String(data?.id))).map((l) => l.action)).toEqual(["add", "edit"]);

  // Rounds pick at random, so look for one that has our own record: other people's rows are never marked.
  await open(page, "/admin/spot-check");
  await expect(page.locator("main li")).toHaveCount(20);
  await fitsPhone(page);
  const spotCard = async (name: string) => {
    for (let round = 1; round <= 60; round++) {
      if (!(await (await page.request.get(`/admin/spot-check?round=${round}`)).text()).includes(name)) continue;
      await open(page, `/admin/spot-check?round=${round}`);
      return page.locator("main li").filter({ hasText: name });
    }
    throw new Error(`no round has ${name}`);
  };
  const card = await spotCard("E2E Admin Contest");
  await card.getByRole("button", { name: t.spot.mismatch }).tap();
  await card.getByLabel(t.spot.note).fill("The page shows another date");
  await card.getByRole("button", { name: t.spot.saveMismatch }).tap();
  await expect(card.getByText(t.spot.marked.spot_mismatch)).toBeVisible();
  expect((await one("competitions", String(data?.id))).needs_recheck).toBe(true);

  // A match is a check too, so it ends a mark.
  const flagged = await insert("scholarships", { ...live("E2E Admin Flagged"), needs_recheck: true });
  const marked = await spotCard("E2E Admin Flagged");
  await marked.getByRole("button", { name: t.spot.match, exact: true }).tap();
  await expect(marked.getByText(t.spot.marked.spot_match)).toBeVisible();
  expect((await one("scholarships", flagged)).needs_recheck).toBe(false);

  // So is a save, also when the round has closed.
  await open(page, `/admin/records/competition/${data?.id}`);
  await expect(page.getByText(t.records.needsRecheck, { exact: true })).toBeVisible();
  await fill("deadline", addDays(karachiToday(), -3));
  await page.getByRole("button", { name: t.records.save }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.saved);
  expect((await one("competitions", String(data?.id))).needs_recheck).toBe(false);
});

test("a board's announced date is saved with its source", async ({ page, context }) => {
  test.skip(deployed);
  await context.addCookies(admin);
  const id = await insert("board_result_history", { board: "E2E Admin Board", region: "Testland", exam: "hssc_part2", year: 2027, status: "not_announced" });
  await open(page, "/admin/boards");
  await fitsPhone(page);
  await page.getByRole("link", { name: /E2E Admin Board/ }).tap();
  await expect(page.getByRole("heading", { name: "E2E Admin Board" })).toBeVisible();
  await open(page, "/admin/boards?board=E2E%20Admin%20Board");
  await page.locator("summary").nth(1).tap();
  const row = page.locator("details").nth(1);
  await row.getByLabel(t.fields.status).selectOption("date_announced");
  await row.getByRole("button", { name: t.boards.save }).tap();
  await expect(row.getByText(t.fieldErrors.required)).toHaveCount(2);
  await row.getByLabel(t.fields.result_date, { exact: true }).fill("2027-09-08");
  await row.getByLabel(t.fields.result_source_url).fill("https://e2e-admin.example.com/result");
  await fitsPhone(page);
  await row.getByRole("button", { name: t.boards.save }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.saved);
  await expect(page.getByText("8 September 2027")).toBeVisible();
  expect(await one("board_result_history", id)).toMatchObject({ status: "date_announced", result_date: "2027-09-08", region: "Testland" });
  expect(await logged(id)).toMatchObject([{ action: "edit" }]);
});

test("a date the weekly search found goes live for every board of its group, and a rejected one doesn't", async ({ page, context }) => {
  test.skip(deployed);
  await context.addCookies(admin);
  const boards = ["E2E Admin Board", "E2E Admin Board 2"];
  await db.from("board_result_history").delete().in("board", boards);
  const row = await insert("board_result_history", { board: boards[0], region: "Testland", exam: "hssc_part2", year: 2027, status: "not_announced", exam_end: "2027-06-10" });
  await insert("board_result_history", { board: boards[1], region: "Testland", exam: "hssc_part2", year: 2026, status: "result_out", result_date: "2026-09-23" });
  const find = { label: "E2E Admin Boards", boards, exam: "hssc_part2", year: 2027, source_url: "https://e2e-admin.example.com/news" };
  const right = await insert("board_date_finds", { ...find, result_date: "2027-09-08", quote: "announced on September 8" });
  const wrong = await insert("board_date_finds", { ...find, result_date: "2027-07-01", quote: "expected on July 1" });
  const card = (date: string) => page.getByRole("listitem").filter({ hasText: "E2E Admin Boards" }).filter({ hasText: date });
  await open(page, "/admin/boards");
  await expect(card("8 September 2027").getByText("announced on September 8")).toBeVisible();
  await fitsPhone(page);
  await page.screenshot({ path: "test-results/admin-finds.png" });
  await card("1 July 2027").getByRole("button", { name: t.boards.rejectFind }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.rejected);
  await expect(card("1 July 2027")).toHaveCount(0);
  await card("8 September 2027").getByRole("button", { name: t.boards.approveFind(2) }).tap();
  await expect(page.getByRole("status")).toHaveText(t.done.approved);
  await expect(card("8 September 2027")).toHaveCount(0);
  const { data } = await db.from("board_result_history").select("board, region, status, result_date, exam_end").in("board", boards).eq("year", 2027).order("board");
  const date = { region: "Testland", status: "date_announced", result_date: "2027-09-08" };
  expect(data).toEqual([{ board: boards[0], ...date, exam_end: "2027-06-10" }, { board: boards[1], ...date, exam_end: null }]);
  expect(await logged(row)).toMatchObject([{ action: "approve" }]);
  expect(await one("board_date_finds", right)).toMatchObject({ status: "approved" });
  expect(await one("board_date_finds", wrong)).toMatchObject({ status: "rejected" });
});
