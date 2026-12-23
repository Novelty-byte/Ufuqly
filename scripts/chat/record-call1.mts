// Runs call 1 live on every chat case and records the outputs for the replay test:
// `node --env-file=.env.local --import tsx scripts/chat/record-call1.mts` (add `--missing` to record only cases
// that have no recording yet).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { CHAT_CASES, caseState, checkCase } from "@/core/chat/cases/chat-cases";
import { runTurn, type Call1Result } from "@/core/chat/turn";
import { geminiCalls } from "@/lib/chat/gemini-calls";
import { messages } from "@/messages/en";
import { loadBoardData } from "@/lib/chat/data";
import { RECORDED_TODAY } from "@/core/chat/cases/recorded";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
const { boards } = await loadBoardData(db);
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { retryOptions: { attempts: 1 } } });
const live = geminiCalls(ai, { main: process.env.GEMINI_MODEL!, backup: process.env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite" }, RECORDED_TODAY);
const FILE = "src/core/chat/cases/call1-recorded.json";
const onlyMissing = process.argv.includes("--missing");
const recorded: Record<string, Call1Result> = onlyMissing && existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const times: number[] = [];
let failed = 0;
for (const c of CHAT_CASES) {
  if (onlyMissing && recorded[c.id]) continue;
  await new Promise((r) => setTimeout(r, 4500)); // Gemini allows 15 requests a minute
  let output: Call1Result | undefined;
  for (let attempt = 1; attempt <= 4 && !output; attempt++) {
    const t0 = performance.now();
    try {
      await runTurn(caseState(c), { type: "text", text: c.message }, {
        readMessage: async (input, signal) => {
          try {
            return (output = await live.readMessage(input, signal, false));
          } catch (e) {
            console.log(`${c.id}: attempt ${attempt} failed: ${(e as { status?: number }).status ?? (e as Error).message.slice(0, 120)}`);
            throw e;
          }
        },
        writeReply: async () => { throw new Error("not recorded"); },
        lookupRecords: async () => [],
        getHistory: async () => { throw new Error("no history in cases"); },
      }, { boards, today: RECORDED_TODAY, messages, call1Ms: 30000 });
      times.push(performance.now() - t0);
    } catch {
      output = undefined;
    }
    if (!output) await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  if (!output) { console.log(`${c.id}: no output after 4 attempts`); failed++; continue; }
  recorded[c.id] = output;
  const replay = await runTurn(caseState(c), { type: "text", text: c.message }, {
    readMessage: async () => output!, writeReply: async () => { throw new Error("template"); },
    lookupRecords: async () => [], getHistory: async () => { throw new Error("none"); },
  }, { boards, today: RECORDED_TODAY, messages });
  const problems = checkCase(c, replay);
  if (problems.length) failed++;
  console.log(`${problems.length ? "FAIL" : "ok  "} ${c.id}${problems.length ? ": " + problems.join("; ") : ""}`);
}
writeFileSync(FILE, JSON.stringify(recorded, null, 2) + "\n");
times.sort((a, b) => a - b);
const pct = (p: number) => Math.round(times[Math.min(times.length - 1, Math.floor(p * times.length))]);
console.log(`${onlyMissing ? "recorded the missing cases" : `${CHAT_CASES.length - failed}/${CHAT_CASES.length} pass`}. call 1 ms: median ${pct(0.5)}, p90 ${pct(0.9)}, max ${pct(0.999)}; over 4000 ms: ${times.filter((t) => t > 4000).length}/${times.length}`);
