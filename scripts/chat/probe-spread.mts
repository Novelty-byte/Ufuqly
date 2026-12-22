// How long call 1 really takes with no time limit, for the main and the backup model side by side: 12
// requests each, one every 4.2 s, so they stay under 15 a minute and finish in about a minute.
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
const calls = geminiCalls(ai, { main: process.env.GEMINI_MODEL!, backup: process.env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite" }, today);
const messages = ["Is Türkiye Bursları open right now, and what does it cover?", "I'm in FBISE pre-med, 2nd year, got 88% in Part I", "actually its federal board not karachi"];

async function spread(backup: boolean) {
  const times = await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      await new Promise((r) => setTimeout(r, i * 4200));
      const t0 = performance.now();
      try {
        await calls.readMessage({ message: messages[i % 3], questionId: "intro", question: "Tell me a bit about yourself.", recent: [], boards, today }, AbortSignal.timeout(20_000), backup);
        return Math.round(performance.now() - t0);
      } catch (e) {
        return `${Math.round(performance.now() - t0)}!${(e as { status?: number }).status ?? "timeout"}`;
      }
    }),
  );
  console.log(backup ? "backup" : "main  ", "in order, ms:", times.join(" "), "| over 4 s or failed:", times.filter((t) => typeof t === "string" || t > 4000).length);
}
await Promise.all([spread(false), spread(true)]);
