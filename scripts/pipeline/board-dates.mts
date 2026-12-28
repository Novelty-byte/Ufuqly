// The weekly search for result dates the boards have announced. It writes to board_date_finds only, where an admin approves
// or rejects each date. The rules are in src/core/board-dates.ts.
//   npx tsx --env-file=.env.local scripts/pipeline/board-dates.mts [--dry-run] [--year 2026]
// Each group of boards costs 1 Tavily credit, and none once its results are out. --year is for trying an old year: it writes nothing.
import { parseArgs } from "node:util";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { BOARD_GROUPS, checkedDates, DATES_SYSTEM, datesOut, datesPrompt, searchFor, TRUSTED_SITES, type BoardGroup, type FoundDate, type Page } from "@/core/board-dates";
import { geminiSchema } from "@/core/chat/prompts";
import { karachiToday, yearOf } from "@/core/dates";

const { values: args } = parseArgs({ options: { "dry-run": { type: "boolean", default: false }, year: { type: "string" } } });
const dry = args["dry-run"] || args.year !== undefined;
// Some boards publish as late as December, and none announces the next year's dates before January.
const year = args.year ? Number(args.year) : yearOf(karachiToday());

if (!process.env.TAVILY_API_KEY) {
  console.log("TAVILY_API_KEY isn't set, so board dates weren't searched for.");
  process.exit(0);
}
const value = z.string().trim().min(1);
const parsed = z.object({ NEXT_PUBLIC_SUPABASE_URL: z.url(), SUPABASE_SERVICE_ROLE_KEY: value, GEMINI_API_KEY: value, GEMINI_MODEL: value, TAVILY_API_KEY: value }).safeParse(process.env);
if (!parsed.success) {
  console.error("Missing or invalid variables:", parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  process.exit(1);
}
const env = parsed.data;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const TEXT_MAX = 8000;

const results = z.object({ results: z.array(z.object({ url: z.string(), title: z.string().nullish(), content: z.string().nullish(), raw_content: z.string().nullish() })) });

async function search(group: BoardGroup): Promise<Page[]> {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { authorization: `Bearer ${env.TAVILY_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ query: searchFor(group, year), search_depth: "basic", max_results: 8, include_domains: TRUSTED_SITES, include_raw_content: "text" }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Tavily answered ${response.status}`);
  return results.parse(await response.json()).results.map((r) => ({ url: r.url, title: r.title ?? "", text: `${r.content ?? ""}\n${(r.raw_content ?? "").slice(0, TEXT_MAX)}` }));
}

/** Gemini sometimes takes too long, so it is asked again before the group counts as failed. */
async function read(group: BoardGroup, pages: Page[], attempt = 1): Promise<FoundDate[]> {
  try {
    return await ask(group, pages);
  } catch (e) {
    if (attempt === 3) throw e;
    await new Promise((r) => setTimeout(r, 5000));
    return read(group, pages, attempt + 1);
  }
}

async function ask(group: BoardGroup, pages: Page[]) {
  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: datesPrompt(group, year, pages),
    config: { systemInstruction: DATES_SYSTEM, responseMimeType: "application/json", responseJsonSchema: geminiSchema(datesOut), temperature: 0, abortSignal: AbortSignal.timeout(45_000) },
  });
  return checkedDates(group, year, pages, datesOut.parse(JSON.parse(response.text ?? "")));
}

const { data: known, error } = await db.from("board_result_history").select("board, exam, status, result_date").eq("year", year).eq("student_group", "all");
if (error) throw new Error(`board_result_history: ${error.code}`);
const saved = (board: string, exam: string) => known.find((k) => k.board === board && k.exam === exam);

let added = 0, failed = 0;
for (const group of BOARD_GROUPS) {
  if (!args.year && group.boards.every((b) => ["hssc_part1", "hssc_part2"].every((exam) => saved(b, exam)?.status === "result_out"))) continue;
  try {
    const pages = await search(group);
    // A date all its boards already have is no news.
    const news = pages.length ? (await read(group, pages)).filter((f) => args.year || f.boards.some((b) => saved(b, f.exam)?.result_date !== f.result_date)) : [];
    for (const f of news) console.log(`${group.label} (${f.boards.length} of ${group.boards.length} boards): ${f.exam} ${f.result_date} (${f.source_url})\n  "${f.quote}"`);
    if (!news.length) console.log(`${group.label}: no new date`);
    if (dry || !news.length) continue;
    const { data, error } = await db.from("board_date_finds").upsert(news.map((f) => ({ ...f, label: group.label, year })), { onConflict: "boards,exam,year,result_date", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(`board_date_finds: ${error.code}`);
    added += data.length;
  } catch (e) {
    failed++;
    console.error(`${group.label} failed: ${(e as Error).message.slice(0, 200)}`);
  }
}
console.log(`${dry ? "Dry run, nothing written. " : ""}${year}: added ${added}, failed ${failed}`);
if (failed > 2) process.exitCode = 1;
