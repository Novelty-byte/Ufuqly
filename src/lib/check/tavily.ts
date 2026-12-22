// Web search for the scam check (POST https://api.tavily.com/search). A basic search costs 1 credit and the free
// plan has 1,000 a month, so the same search isn't paid for twice in a day.
import { z } from "zod";
import type { Page } from "@/core/check/prompts";

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP = 200;
const TEXT_MAX = 700;
const kept = new Map<string, { at: number; pages: Page[] }>();

const answerSchema = z.object({ results: z.array(z.object({ url: z.string(), title: z.string().nullish(), content: z.string().nullish() })) });

export async function tavilySearch(apiKey: string | undefined, query: string, signal: AbortSignal, fetcher: typeof fetch = fetch, now = Date.now()): Promise<Page[]> {
  const known = kept.get(query);
  if (known && now - known.at < DAY_MS) return known.pages;
  if (!apiKey) throw Object.assign(new Error("no key"), { name: "TAVILY_API_KEY is not set" });
  const response = await fetcher("https://api.tavily.com/search", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ query, search_depth: "basic", max_results: 6 }),
    signal,
  });
  // 432 and 433: the month's credits are used up
  if (!response.ok) throw Object.assign(new Error("tavily"), { status: response.status });
  const { results } = answerSchema.parse(await response.json());
  const pages = results.filter((r) => /^https?:\/\//i.test(r.url)).map((r) => ({ url: r.url, title: r.title ?? "", text: (r.content ?? "").slice(0, TEXT_MAX) }));
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value as string);
  kept.set(query, { at: now, pages });
  return pages;
}
