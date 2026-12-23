// The weekly pipeline: reads the pages in source_pages and two hackathon feeds, and puts what is new or changed in
// review_queue for an admin. It writes to those two tables only. The rules are in src/core/pipeline.ts.
//   npx tsx --env-file=.env.local scripts/pipeline/run.mts [--dry-run] [--pages 1,2,3] [--no-feeds]
// --dry-run writes nothing. Each page costs 1 Firecrawl credit (a PDF up to 5); the feeds are free.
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
import { checked, decide, EXTRACT, extractPrompt, EXTRACT_SYSTEM, FEED_MAX, fromDevpost, fromHackClub, similar, stableText, type FeedItem, type LiveRow, type QueueRow } from "@/core/pipeline";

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
/** Names and addresses are for a person at their own computer, never for the public log. */
const detail = (text: string) => process.env.CI || console.log(`  ${text}`);

const live: Record<Kind, LiveRow[]> = {
  scholarship: got("scholarships", await db.from("scholarships").select("*")),
  competition: got("competitions", await db.from("competitions").select("*")),
};
const queue: QueueRow[] = got("review_queue", await db.from("review_queue").select("id, kind, match_key, content_hash, status"));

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
  queue.push({ id, kind, match_key: d.match_key, content_hash: hash, status: "pending" });
  count.added++;
  return true;
}

// ---------- Pages ----------

let lastCall = 0;
/** Gemini's free plan allows 15 requests a minute. */
async function read(kind: Kind, page: { url: string; text: string }): Promise<Values[]> {
  for (let attempt = 1; ; attempt++) {
    await new Promise((r) => setTimeout(r, Math.max(0, lastCall + 4500 * attempt - Date.now())));
    lastCall = Date.now();
    try {
      const response = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: extractPrompt(kind, page, live[kind], today),
        config: { systemInstruction: EXTRACT_SYSTEM, responseMimeType: "application/json", responseJsonSchema: geminiSchema(EXTRACT[kind]), temperature: 0, abortSignal: AbortSignal.timeout(60_000) },
      });
      return checked(kind, EXTRACT[kind].parse(JSON.parse(response.text ?? "")).records, page);
    } catch (e) {
      if (attempt === 3) throw e;
    }
  }
}

async function readPage(page: SourcePage): Promise<void> {
  const doc = await firecrawl.scrape(page.url, { formats: ["markdown"], onlyMainContent: true, maxAge: 0, timeout: 60_000, parsers: [{ type: "pdf", maxPages: 5 }] });
  const text = doc.markdown ?? "";
  const status = doc.metadata?.statusCode ?? 200;
  if (status >= 400 || stableText(text).length < 200) throw new Error(`no usable page (${status})`);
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
    const { name, message, status } = e as { name: string; message: string; status?: number };
    console.error(`page ${page.id} failed: ${process.env.CI ? `${name} ${status ?? ""}` : message.slice(0, 200)}`);
  }
}

// ---------- Hackathon feeds ----------

const json = async (url: string): Promise<unknown> => {
  const response = await fetch(url, { headers: { "User-Agent": "Ufuqly/0.1" }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};
const list_ = z.object({ hackathons: z.array(z.unknown()) });

async function feed(name: string, items: () => Promise<FeedItem[]>): Promise<FeedItem[]> {
  try {
    const all = await items();
    detail(`${name}: ${all.length} open to our students`);
    let added = 0;
    for (const { key, values } of all) {
      if (added === FEED_MAX) break;
      if (await offer("competition", values, sha(JSON.stringify(values)), { url: String(values.official_url), text: "" }, key)) added++;
    }
    return all;
  } catch (e) {
    count.failed++;
    console.error(`${name} failed: ${(e as Error).message}`);
    return [];
  }
}

if (!args["no-feeds"]) {
  const onDevpost = await feed("Devpost", async () => {
    const pages: unknown[] = [];
    for (let n = 1; n <= 10; n++) {
      const { hackathons } = list_.parse(await json(`https://devpost.com/api/hackathons?status[]=open&page=${n}`));
      pages.push(...hackathons);
      if (hackathons.length < 9) break;
    }
    return fromDevpost(pages, today);
  });
  // Some are on both lists; Devpost's has the real deadline.
  await feed("Hack Club", async () =>
    fromHackClub(z.array(z.unknown()).parse(await json("https://hackathons.hackclub.com/api/events/upcoming")), today).filter((h) => !onDevpost.some((d) => similar(String(d.values.name), String(h.values.name)))),
  );
}

console.log(`${dry ? "Dry run, nothing written. " : ""}${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(", ")}`);
if (count.failed > Math.max(2, count.pages / 4)) process.exitCode = 1;
