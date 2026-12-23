// Gemini's calls for the scam check. Free of server-only imports, so the tests and the live script can use it.
import { ThinkingLevel, type ContentListUnion, type GenerateContentConfig, type GoogleGenAI } from "@google/genai";
import type { z } from "zod";
import { geminiSchema } from "@/core/chat/prompts";
import { BACKUP_MS, withBackup } from "@/core/chat/turn";
import { aboutElsewhere } from "@/core/check/elsewhere";
import { hostOf, isOfficial, URL_IN_TEXT } from "@/core/check/links";
import type { CheckRecord } from "@/core/check/match";
import { explainPrompt, explainSystem, explainSchema, IMAGE_SYSTEM, imageSchema, NAMES_SYSTEM, namesPrompt, namesSchema, pagesPrompt, pagesSystem, pagesSchema, type Page, type RawPages } from "@/core/check/prompts";
import { redact } from "@/core/check/text";
import type { Lang } from "@/messages/lang";
import type { SearchFinding } from "@/core/check/verdict";

export type Model = { ai: GoogleGenAI; model: string };
export type Models = readonly [main: Model, backup: Model];
export type Picture = { mimeType: string; data: string };

async function ask<S extends z.ZodType>({ ai, model }: Model, schema: S, contents: ContentListUnion, config: GenerateContentConfig): Promise<{ out: z.infer<S> }> {
  const response = await ai.models.generateContent({
    model,
    contents,
    config: { responseMimeType: "application/json", responseJsonSchema: geminiSchema(schema), temperature: 0, thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL }, ...config },
  });
  return { out: schema.parse(JSON.parse(response.text ?? "")) };
}

/** The main model, and the backup beside it when the main one is slow or fails, as in the chat: they have their own quotas. */
const either = <T>([main, backup]: Models, call: (model: Model, signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> =>
  withBackup(BACKUP_MS, (s, useBackup) => call(useBackup ? backup : main, s), signal);

const CLAIM_MAX = 220;
const NAME_MAX = 160;
const WARNS = /\b(?:scam|fraud|fake|bogus|phishing|imperson|cheat|dupe|beware|hoax|forged|warn)/i;

/**
 * What code keeps of Gemini's reading: an official page only on an official domain, and a warning only from a
 * page the search returned that really has such words in it.
 */
export function keepBacked(raw: RawPages, pages: readonly Page[], known: ReadonlySet<string>): SearchFinding {
  const plain = (text: string) => redact(text).replace(URL_IN_TEXT, "").replace(/\s+/g, " ").trim().slice(0, CLAIM_MAX);
  const page = pages[(raw.official_page ?? 0) - 1];
  const warnings = raw.scam_warnings.flatMap(({ page: n, claim }) => {
    const source = pages[n - 1];
    return source && plain(claim) && WARNS.test(`${source.title} ${source.text}`) ? [{ claim: plain(claim), url: source.url }] : [];
  });
  return {
    official: page && isOfficial(hostOf(page.url), known) ? { url: page.url, title: plain(page.title) } : null,
    warnings: warnings.filter((w, i) => warnings.findIndex((o) => o.url === w.url) === i).slice(0, 3),
    named: true,
  };
}

export type Find = (query: string, signal: AbortSignal) => Promise<Page[]>;

/**
 * Only the programme's and provider's names are searched for, never the post. `record` is the one the post
 * names: then we have the name and the official page, and only warnings are left to look for.
 */
export async function searchWeb(models: Models, find: Find, post: string, record: CheckRecord | null, known: ReadonlySet<string>, signal: AbortSignal, lang: Lang = "en"): Promise<SearchFinding> {
  const names = record
    ? { programme: record.name, provider: record.provider }
    : (await either(models, (model, s) => ask(model, namesSchema, namesPrompt(post), { systemInstruction: NAMES_SYSTEM, abortSignal: s }), signal)).out;
  const name = [...new Set([names.programme, names.provider].map((n) => redact(n).trim()).filter(Boolean))].join(", ").slice(0, NAME_MAX);
  if (!name) return { official: null, warnings: [], named: false };
  const queries = [`${name} scam fraud fake warning`, ...(record ? [] : [`${name} official website`])];
  const found = (await Promise.all(queries.map((query) => find(query, signal)))).flat();
  // A record from another country is itself abroad, so pages from there are about it.
  const abroad = Boolean(record?.country && record.country !== "Pakistan");
  const elsewhere = (page: Page) => !abroad && aboutElsewhere(page, `${post} ${name}`);
  const pages = found.filter((p, i) => found.findIndex((o) => o.url === p.url) === i && !elsewhere(p));
  if (pages.length === 0) return { official: null, warnings: [], named: true };
  const { out } = await either(models, (model, s) => ask(model, pagesSchema, pagesPrompt(name, pages), { systemInstruction: pagesSystem(lang), abortSignal: s }), signal);
  const backed = keepBacked(out, pages, known);
  const kept = { ...backed, warnings: backed.warnings.filter((w) => !elsewhere({ url: w.url, title: "", text: w.claim })) };
  return record ? { ...kept, official: null } : kept; // our record's own page is the official one
}

export async function readPicture(models: Models, picture: Picture, signal: AbortSignal): Promise<string> {
  const { out } = await either(models, (model, s) => ask(model, imageSchema, [{ inlineData: picture }, { text: "The picture." }], { systemInstruction: IMAGE_SYSTEM, abortSignal: s }), signal);
  return out.text;
}

export async function explain(models: Models, evidence: readonly string[], signal: AbortSignal, lang: Lang = "en"): Promise<string> {
  const { out } = await either(models, (model, s) => ask(model, explainSchema, explainPrompt(evidence), { systemInstruction: explainSystem(lang), abortSignal: s }), signal);
  return out.explanation.trim();
}
