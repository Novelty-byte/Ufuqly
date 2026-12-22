// How long call 1 really takes, with no time limit: 12 requests, one every 4.2 s, so they stay under
// 15 a minute and finish in about a minute.
// `node --env-file=.env.local --import tsx scripts/chat/probe-spread.mts`
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { karachiToday } from "@/core/dates";
import { geminiCalls } from "@/lib/chat/gemini-calls";

const today = karachiToday();
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
const { data, error } = await db.from("board_result_history").select("board");
if (error) throw new Error(error.message);
const boards = [...new Set(data.map((r) => r.board as string))].sort();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { retryOptions: { attempts: 1 } } });
const calls = geminiCalls(ai, process.env.GEMINI_MODEL!, today);
const messages = ["Is Türkiye Bursları open right now, and what does it cover?", "I'm in FBISE pre-med, 2nd year, got 88% in Part I", "actually its federal board not karachi"];

const times = await Promise.all(
  Array.from({ length: 12 }, async (_, i) => {
    await new Promise((r) => setTimeout(r, i * 4200));
    const t0 = performance.now();
    try {
      const out = await calls.readMessage({ message: messages[i % 3], questionId: "intro", question: "Tell me a bit about yourself.", recent: [], boards, today }, AbortSignal.timeout(20_000));
      const ms = Math.round(performance.now() - t0);
      console.log(`${ms} ms`, out.kind);
      return ms;
    } catch (e) {
      console.log(`${Math.round(performance.now() - t0)} ms ERROR`, (e as { status?: number }).status ?? (e as Error).message.slice(0, 120));
      return null;
    }
  }),
);
const ok = times.filter((t): t is number => t !== null).sort((a, b) => a - b);
console.log("sorted:", ok.join(" "), "| over 4 s:", ok.filter((t) => t > 4000).length, "of", times.length);
