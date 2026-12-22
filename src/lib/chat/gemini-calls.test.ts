import type { GoogleGenAI } from "@google/genai";
import { describe, expect, it } from "vitest";
import { withBackup } from "@/core/chat/turn";
import { geminiCalls } from "./gemini-calls";

const input = { message: "hi", questionId: "board" as const, question: "Which board?", recent: [], boards: ["Test Board"], today: "2026-12-22" };
const good = JSON.stringify({ kind: "answer", asks_about: "none", confidence: "high", facts: [] });

/** A stand-in for one key's client: it records the models it was asked for. */
function client(answer: (signal: AbortSignal) => Promise<string>) {
  const asked: string[] = [];
  const generateContent = async ({ model, config }: { model: string; config: { abortSignal: AbortSignal } }) => {
    asked.push(model);
    return { text: await answer(config.abortSignal) };
  };
  return { asked, ai: { models: { generateContent } } as unknown as GoogleGenAI };
}
const never = (signal: AbortSignal) => new Promise<string>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
const models = { main: "main-model", backup: "backup-model" };

describe("the backup key", () => {
  it.each([
    ["is late", never],
    ["is out of quota", () => Promise.reject(Object.assign(new Error("quota"), { status: 429 }))],
  ])("answers with its own model when the main key %s", async (_, main) => {
    const first = client(main);
    const second = client(async () => good);
    const { readMessage } = geminiCalls(first.ai, models, "2026-12-22", second.ai);
    await expect(withBackup(20, (signal, backup) => readMessage(input, signal, backup), new AbortController().signal)).resolves.toBeDefined();
    expect(first.asked).toEqual(["main-model"]);
    expect(second.asked).toEqual(["backup-model"]);
  });

  it("isn't needed: without one, the backup request uses the main key", async () => {
    const only = client(async () => good);
    await geminiCalls(only.ai, models, "2026-12-22").readMessage(input, new AbortController().signal, true);
    expect(only.asked).toEqual(["backup-model"]);
  });
});
