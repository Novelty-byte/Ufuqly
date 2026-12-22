// Measures call 1 and call 2 with the real prompts: `node --env-file=.env.local --import tsx scripts/chat/probe-latency.mts`
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { geminiCalls } from "@/lib/chat/gemini-calls";
import { karachiToday } from "@/core/dates";

const today = karachiToday();
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
const { data, error } = await db.from("board_result_history").select("board");
if (error) throw new Error(error.message);
const boards = [...new Set(data.map((r) => r.board as string))].sort();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { retryOptions: { attempts: 1 } } });
const calls = geminiCalls(ai, { main: process.env.GEMINI_MODEL!, backup: process.env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite" }, today);
const messages = [
  "im in karachi board 2nd year pre med, got 88% in part 1, want uk or turkey",
  "got 140% lol",
  "actually its federal board not karachi",
  "when is the deadline for turkiye burslari",
  "who won the cricket match",
];
for (const message of messages) {
  const t0 = performance.now();
  try {
    const out = await calls.readMessage({ message, questionId: "intro", question: "Tell me a bit about yourself.", recent: [], boards, today }, AbortSignal.timeout(15000), false);
    console.log(`call1 ${Math.round(performance.now() - t0)} ms`, JSON.stringify(out));
  } catch (e) {
    console.log(`call1 ${Math.round(performance.now() - t0)} ms ERROR`, (e as { status?: number }).status ?? (e as Error).message.slice(0, 80));
  }
}
const ctx = {
  kind: "answer" as const, student_message: messages[0], recent_turns: [], known_facts: ["BIEK Karachi", "Pre-Medical", "Class 12 (2nd Year)", "88% in Part I", "United Kingdom and Türkiye"],
  understood_now: ["BIEK Karachi", "Pre-Medical", "Class 12 (2nd Year)", "88% in Part I", "United Kingdom and Türkiye"], changed: [], refused: [],
  next_question: "What would you like to study?", steer_back: false, records: [], result_clock: [], app_facts: [],
};
for (let i = 0; i < 3; i++) {
  const t0 = performance.now();
  try {
    const out = await calls.writeReply(ctx, AbortSignal.timeout(15000), false);
    console.log(`call2 ${Math.round(performance.now() - t0)} ms`, JSON.stringify(out));
  } catch (e) {
    console.log(`call2 ${Math.round(performance.now() - t0)} ms ERROR`, (e as { status?: number }).status ?? (e as Error).message.slice(0, 80));
  }
}
