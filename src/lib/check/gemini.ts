// Gemini's calls for the scam check. Free of server-only imports, so the tests and the live script can use it.
import { ThinkingLevel, type ContentListUnion, type GenerateContentConfig, type GenerateContentResponse, type GoogleGenAI } from "@google/genai";
import type { z } from "zod";
import { geminiSchema } from "@/core/chat/prompts";
import { domainOf, hostOf, isOfficial, URL_IN_TEXT } from "@/core/check/links";
import { EXPLAIN_SYSTEM, explainPrompt, explainSchema, IMAGE_SYSTEM, imageSchema, SEARCH_SYSTEM, searchPrompt, searchSchema, type RawSearch } from "@/core/check/prompts";
import { redact } from "@/core/check/text";
import type { SearchFinding } from "@/core/check/verdict";

export type Model = { ai: GoogleGenAI; model: string };
export type Picture = { mimeType: string; data: string };

async function ask<S extends z.ZodType>({ ai, model }: Model, schema: S, contents: ContentListUnion, config: GenerateContentConfig): Promise<{ out: z.infer<S>; response: GenerateContentResponse }> {
  const response = await ai.models.generateContent({
    model,
    contents,
    config: { responseMimeType: "application/json", responseJsonSchema: geminiSchema(schema), temperature: 0, thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL }, ...config },
  });
  return { out: schema.parse(JSON.parse(response.text ?? "")), response };
}

/** The main model, then the backup if it fails: they have their own quotas. */
async function either<T>(models: readonly Model[], call: (model: Model) => Promise<T>): Promise<T> {
  let failure: unknown;
  for (const model of models) {
    try {
      return await call(model);
    } catch (e) {
      failure = e;
    }
  }
  throw failure;
}

const CLAIM_MAX = 220;

/**
 * What code keeps of a search: a warning only with a source the search really returned, an official page only
 * on an official domain. Without any returned pages the answer came from memory, so there is no finding.
 */
export function keepGrounded(raw: RawSearch, response: Pick<GenerateContentResponse, "candidates">, known: ReadonlySet<string>): SearchFinding {
  const grounding = response.candidates?.[0]?.groundingMetadata;
  // Google puts the page's domain in `title`; `uri` is its own redirect to the page.
  const returned = new Set((grounding?.groundingChunks ?? []).flatMap(({ web }) => [web?.title ?? "", hostOf(web?.uri ?? "")]).filter((h) => /^[\w-]+(?:\.[\w-]+)+$/.test(h)).map(domainOf));
  if (returned.size === 0) throw new Error("the answer isn't grounded in a search");
  const real = (url: string) => /^https?:\/\//i.test(url) && returned.has(domainOf(hostOf(url)));
  const plain = (text: string) => redact(text).replace(URL_IN_TEXT, "").replace(/\s+/g, " ").trim().slice(0, CLAIM_MAX);
  const page = raw.official_page;
  return {
    official: page && real(page.url) && isOfficial(hostOf(page.url), known) ? { url: page.url, title: plain(page.title) } : null,
    warnings: raw.scam_warnings.filter((w) => real(w.source_url) && plain(w.claim)).slice(0, 3).map((w) => ({ claim: plain(w.claim), url: w.source_url })),
    suggestions: grounding?.searchEntryPoint?.renderedContent ?? "",
  };
}

/** Takes the post after `redact`: no phone number, CNIC number or email may reach a search. */
export async function searchWeb(models: readonly Model[], post: string, known: ReadonlySet<string>, signal: AbortSignal): Promise<SearchFinding> {
  return either(models, async (model) => {
    const { out, response } = await ask(model, searchSchema, searchPrompt(post), { systemInstruction: SEARCH_SYSTEM, tools: [{ googleSearch: {} }], abortSignal: signal });
    return keepGrounded(out, response, known);
  });
}

export async function readPicture(models: readonly Model[], picture: Picture, signal: AbortSignal): Promise<string> {
  const { out } = await either(models, (model) => ask(model, imageSchema, [{ inlineData: picture }, { text: "The picture." }], { systemInstruction: IMAGE_SYSTEM, abortSignal: signal }));
  return out.text;
}

export async function explain(models: readonly Model[], evidence: readonly string[], signal: AbortSignal): Promise<string> {
  const { out } = await either(models, (model) => ask(model, explainSchema, explainPrompt(evidence), { systemInstruction: EXPLAIN_SYSTEM, abortSignal: signal }));
  return out.explanation.trim();
}
