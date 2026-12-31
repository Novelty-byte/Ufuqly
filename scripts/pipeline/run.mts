// The weekly pipeline: reads the pages in source_pages and Hack Club's and Devpost's hackathon lists, and puts what is new or changed in
// review_queue for an admin. It writes to those two tables only. The rules are in src/core/pipeline.ts.
//   npx tsx --env-file=.env.local scripts/pipeline/run.mts [--dry-run] [--pages 1,2,3] [--no-feeds]
// --dry-run writes nothing. Each page costs 1 Firecrawl credit (a PDF up to 5, a page with little text 2); the hackathon lists are free.
// The repo and its Actions logs are public and our source list isn't, so in Actions it prints page ids and counts only.
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { GoogleGenAI } from "@google/genai";
import { Firecrawl } from "@mendable/firecrawl-js";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Kind, Values } from "@/core/admin/record";
import { geminiSchema } from "@/core/chat/prompts";
import { karachiToday } from "@/core/dates";
import { checked, decide, everyRow, EXTRACT, extractPrompt, EXTRACT_SYSTEM, FEED_MAX, fromDevpost, fromHackClub, listedElsewhere, stableText, type LiveRow, type QueueRow } from "@/core/pipeline";

const { values: args } = parseArgs({ options: { "dry-run": { type: "boolean", default: false }, pages: { type: "string" }, "no-feeds": { type: "boolean", default: false } } });
const dry = args["dry-run"];
const value = z.string().trim().min(1);
const parsed = z
  .object({ NEXT_PUBLIC_SUPABASE_URL: z.url(), SUPABASE_SERVICE_ROLE_KEY: value, GEMINI_API_KEY: value, GEMINI_MODEL: value, FIRECRAWL_API_KEY: value })
  .safeParse(process.env);
if (!parsed.success) {
  console.error("Missing or invalid variables:", parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  process.exit(1);
}
const env = parsed.data;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const firecrawl = new Firecrawl({ apiKey: env.FIRECRAWL_API_KEY });
const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const today = karachiToday();

type SourcePage = { id: number; url: string; kind: Kind | "board"; content_hash: string | null };
const got = <T,>(what: string, r: { data: unknown; error: { code: string } | null }): T => {
  if (r.error) throw new Error(`${what}: ${r.error.code}`);
  return r.data as T;
};
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const count = { pages: 0, unchanged: 0, failed: 0, added: 0, updated: 0, same: 0, reviewed: 0 };
/** An error whose message names no page or site, so the public log may show it. */
class PageError extends Error {}
/** Names and addresses are for a person at their own computer, never for the public log. */
const detail = (text: string) => process.env.CI || console.log(`  ${text}`);

const whole = <T extends { id: string }>(table: string, columns = "*") => everyRow<T>(async (after) => got(table, await db.from(table).select(columns).gt("id", after).order("id").limit(1000)));
const live: Record<Kind, LiveRow[]> = { scholarship: await whole("scholarships"), competition: await whole("competitions") };
const queue = await whole<QueueRow>("review_queue", "id, kind, match_key, content_hash, status, values:extracted_json");

/** Returns whether it added an item. */
async function offer(kind: Kind, values: Values, hash: string, source: { url: string; text: string }, feedKey?: string): Promise<boolean> {
  const d = decide(kind, values, hash, live[kind], queue, today, feedKey);
  if (d.do === "nothing") {
    count[d.why]++;
    detail(`${d.why}: ${values.name}`);
    return false;
  }
  detail(`${d.do} ${d.change_type}: ${values.name}`);
  const row = { kind, change_type: d.change_type, extracted_json: d.values, raw_markdown: source.text.slice(0, 20_000), source_url: source.url, match_key: d.match_key, content_hash: hash, live_record_id: d.live_record_id };
  if (d.do === "update") {
    if (!dry) got("review_queue", await db.from("review_queue").update({ ...row, updated_at: new Date().toISOString() }).eq("id", d.id).eq("status", "pending"));
    count.updated++;
    return false;
  }
  const id = dry ? "dry" : got<{ id: string }>("review_queue", await db.from("review_queue").insert(row).select("id").single()).id;
  queue.push({ id, kind, match_key: d.match_key, content_hash: hash, status: "pending", values: d.values });
  count.added++;
  return true;
}

// ---------- Pages ----------

let lastCall = 0;
/** Gemini's free plan allows 15 requests a minute. */
async function read(kind: Kind, page: { url: string; text: string }): Promise<Values[]> {
  // New records that still wait for an admin are known too, so their names stay the same.
  const waiting = queue.filter((q) => q.kind === kind && q.status === "pending" && q.values?.official_url).map((q) => q.values as LiveRow);
  for (let attempt = 1; ; attempt++) {
    await new Promise((r) => setTimeout(r, Math.max(0, lastCall + 4500 * attempt - Date.now())));
    lastCall = Date.now();
    try {
      const response = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: extractPrompt(kind, page, [...live[kind], ...waiting], today),
        config: { systemInstruction: EXTRACT_SYSTEM, responseMimeType: "application/json", responseJsonSchema: geminiSchema(EXTRACT[kind]), temperature: 0, abortSignal: AbortSignal.timeout(60_000) },
      });
      return checked(kind, EXTRACT[kind].parse(JSON.parse(response.text ?? "")).records, page);
    } catch (e) {
      if (attempt === 3) throw e;
    }
  }
}

/** The page itself, asked for in our own name. Links in it are made whole, as the text is read without its address. */
async function download(url: string) {
  const response = await fetch(url, { headers: { "User-Agent": "Ufuqly/0.1" }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new PageError(`the site answered ${response.status}`);
  if (response.headers.get("content-type")?.includes("pdf")) return { data: Buffer.from(await response.arrayBuffer()), filename: "page.pdf", contentType: "application/pdf" };
  return { data: (await response.text()).replace(/<head[^>]*>/i, `$&<base href="${response.url}">`), filename: "page.html", contentType: "text/html" };
}

let lastScrape = 0;
/**
 * Firecrawl's free plan allows 10 pages a minute and answers 429 past that, so they are spaced out and tried again.
 * Some Pakistani and Korean sites turn its proxies away, some with an error page of their own: then we fetch the page,
 * and Firecrawl only turns it into text.
 */
async function scrape(url: string, onlyMainContent: boolean): Promise<string> {
  let direct = false;
  for (let attempt = 1; ; attempt++) {
    await new Promise((r) => setTimeout(r, Math.max(0, lastScrape + 6500 - Date.now())));
    lastScrape = Date.now();
    try {
      const options = { formats: ["markdown" as const], onlyMainContent, timeout: 60_000, parsers: [{ type: "pdf" as const, maxPages: 5 }] };
      const doc = direct ? await firecrawl.parse(await download(url), options) : await firecrawl.scrape(url, { ...options, maxAge: 0 });
      const status = doc.metadata?.statusCode ?? 200;
      if (status >= 400) throw new PageError(`the site answered ${status}`);
      return doc.markdown ?? "";
    } catch (e) {
      const busy = (e as { status?: number }).status === 429;
      if (attempt === 4 || (direct && !busy)) throw e;
      if (busy) await new Promise((r) => setTimeout(r, 30_000));
      else direct = true;
    }
  }
}

const tooShort = (text: string) => stableText(text).length < 200;

async function readPage(page: SourcePage): Promise<void> {
  // Boards put announcements beside the main text, and some sites have nothing that looks like main text.
  let text = await scrape(page.url, page.kind !== "board");
  if (tooShort(text) && page.kind !== "board") text = await scrape(page.url, false);
  if (tooShort(text)) throw new PageError("almost no text on the page");
  const hash = sha(stableText(text));
  const changed = hash !== page.content_hash;
  if (!changed) count.unchanged++;
  // A board's page only gets its date of change: board dates are entered by hand on the Board dates tab.
  else if (page.kind !== "board") for (const values of await read(page.kind, { url: page.url, text })) await offer(page.kind, values, hash, { url: page.url, text });
  // Saved last, so a page that failed halfway is read again next week.
  const now = new Date().toISOString();
  if (!dry) got("source_pages", await db.from("source_pages").update({ content_hash: hash, last_fetched: now, ...(changed && page.content_hash && { last_changed: now }) }).eq("id", page.id));
}

const ids = args.pages?.split(",").map(Number);
let list = db.from("source_pages").select("id, url, kind, content_hash").eq("active", true).order("last_fetched", { nullsFirst: true }).order("id");
if (ids) list = list.in("id", ids);
for (const page of got<SourcePage[]>("source_pages", await list)) {
  count.pages++;
  detail(`page ${page.id}: ${page.url}`);
  try {
    await readPage(page);
  } catch (e) {
    count.failed++;
    const { name, message, status, code } = e as { name: string; message: string; status?: number; code?: string };
    console.error(`page ${page.id} failed: ${!process.env.CI || e instanceof PageError ? message.slice(0, 200) : [name, status, code].filter(Boolean).join(" ")}`);
  }
}

// ---------- Hackathon lists ----------

const list_ = z.object({ hackathons: z.array(z.unknown()) });

async function json(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { "User-Agent": "Ufuqly/0.1" }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const devpostList = async () => {
  const all: unknown[] = [];
  for (let n = 1; n <= 10; n++) {
    const { hackathons } = list_.parse(await json(`https://devpost.com/api/hackathons?status[]=open&page=${n}`));
    all.push(...hackathons);
    if (hackathons.length < 9) break;
  }
  return fromDevpost(all, today);
};
const hackClubList = async () => fromHackClub(z.array(z.unknown()).parse(await json("https://hackathons.hackclub.com/api/events/upcoming")), today);

if (!args["no-feeds"]) {
  const queued = got<{ match_key: string; name: string | null }[]>("review_queue", await db.from("review_queue").select("match_key, name:extracted_json->>name").eq("kind", "competition"));
  const names = [...live.competition, ...queued].map((r) => ({ match_key: r.match_key, name: r.name ?? "" }));
  let added = 0;
  // Hack Club first: a school student can enter those, while many on Devpost ask for 18.
  for (const [site, read] of [["Hack Club", hackClubList], ["Devpost", devpostList]] as const) {
    try {
      const open = await read();
      detail(`${site}: ${open.length} open to our students`);
      for (const item of open) {
        if (added === FEED_MAX) break;
        const { key, values } = item;
        // One that already waits for an admin stays as it is: someone may have completed it by hand.
        if (listedElsewhere(item, names) || queue.some((q) => q.match_key === key && q.status === "pending")) {
          count.same++;
          continue;
        }
        names.push({ match_key: key, name: String(values.name) });
        if (await offer("competition", values, sha(JSON.stringify(values)), { url: String(values.official_url), text: "" }, key)) added++;
      }
    } catch (e) {
      count.failed++;
      console.error(`${site} failed: ${(e as Error).message}`);
    }
  }
}

console.log(`${dry ? "Dry run, nothing written. " : ""}${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(", ")}`);
if (count.failed > Math.max(2, count.pages / 4)) process.exitCode = 1;
