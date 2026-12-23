// Call 1 and call 2 through Gemini. Kept free of server-only imports so the live recording script can
// use it; the route gets its client from src/lib/gemini.ts.
import { ThinkingLevel, type GoogleGenAI } from "@google/genai";
import type { z } from "zod";
import { CALL1_SYSTEM, call1Prompt, call1Schema, call2Prompt, call2Schema, call2System, geminiSchema, toRawFacts } from "@/core/chat/prompts";
import type { Call1Result, TurnDeps } from "@/core/chat/turn";
import type { IsoDate } from "@/core/types";
import type { Lang } from "@/messages/lang";

async function generateJson<S extends z.ZodType>(
  ai: GoogleGenAI,
  model: string,
  schema: S,
  json: Record<string, unknown>,
  system: string,
  prompt: string,
  signal: AbortSignal,
): Promise<z.infer<S>> {
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      responseJsonSchema: json,
      temperature: 0,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      abortSignal: signal,
    },
  });
  return schema.parse(JSON.parse(response.text ?? ""));
}

/** `backupAi` is the client with the backup key; without one, the backup request uses the main key. */
export function geminiCalls(ai: GoogleGenAI, models: { main: string; backup: string }, today: IsoDate, backupAi: GoogleGenAI = ai, lang: Lang = "en"): Pick<TurnDeps, "readMessage" | "writeReply"> {
  const pick = (backup: boolean) => (backup ? ([backupAi, models.backup] as const) : ([ai, models.main] as const));
  const call1Json = geminiSchema(call1Schema);
  const call2Json = geminiSchema(call2Schema);
  return {
    async readMessage(input, signal, backup): Promise<Call1Result> {
      const out = await generateJson(...pick(backup), call1Schema, call1Json, CALL1_SYSTEM, call1Prompt(input, today), signal);
      const asks = out.asks_about === "none" ? null : out.asks_about;
      return { kind: out.kind, asks_about: asks, confidence: out.confidence, facts: toRawFacts(out.facts, input.boards) };
    },
    async writeReply(ctx, signal, backup) {
      return generateJson(...pick(backup), call2Schema, call2Json, call2System(lang), call2Prompt(ctx), signal);
    },
  };
}
