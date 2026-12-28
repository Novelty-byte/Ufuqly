// POST /api/chat/turn: one chat turn (UFUQLY_BUILD_NOTES.md section 5). The record lookup for side
// questions happens here, through the server-key-gated functions: there is no other records endpoint.
import { createClient } from "@supabase/supabase-js";
import { pickFromShortlist } from "@/core/chat/shortlist";
import { karachiToday } from "@/core/dates";
import { geminiCalls } from "@/lib/chat/gemini-calls";
import { loadBoardData, lookupRecords } from "@/lib/chat/data";
import { handleTurn } from "@/lib/chat/handler";
import { serverEnv } from "@/lib/env";
import { geminiClients } from "@/lib/gemini";
import { overLimit, tooMany } from "@/lib/limit";
import { loadPlan, toChatRecord } from "@/lib/plan/data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { messagesFor } from "@/messages/all";
import { toLang } from "@/messages/lang";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const today = karachiToday();
  const gemini = geminiClients();
  let boardData;
  const start = performance.now();
  const typed = (body as { input?: { type?: unknown } } | null)?.input?.type === "text"; // only these are read by Gemini
  const limited = typed ? overLimit(request, "chat", { db, serverKey: env.SERVER_RECORDS_KEY }) : false;
  try {
    boardData = await loadBoardData(db);
  } catch (e) {
    // The code (e.g. a PostgREST error code) holds no secrets; the full message goes to the server log.
    console.error("chat turn: board data unavailable:", (e as Error).message);
    return Response.json({ error: "unavailable", code: (e as { code?: string }).code ?? "network" }, { status: 503 });
  }
  if (await limited) return tooMany();
  const boards = `boards;dur=${Math.round(performance.now() - start)}`;
  const lang = toLang((body as { lang?: unknown } | null)?.lang);
  const reply = await handleTurn(
    body,
    {
      ...geminiCalls(gemini.main, { main: env.GEMINI_MODEL, backup: env.GEMINI_BACKUP_MODEL }, today, gemini.backup, lang),
      lookupRecords: async (query, levels, message) => {
        // The student's own shortlist, once they have one; the session's own rows only (RLS).
        const own = await supabaseServer();
        const id = await currentUserId(own);
        const plan = id ? await loadPlan({ db: own, serverKey: env.SERVER_RECORDS_KEY }, id) : null;
        if (plan) return pickFromShortlist(query, message, plan.records.map(toChatRecord), today);
        return lookupRecords(db, env.SERVER_RECORDS_KEY, query, levels);
      },
      getHistory: async (board) => boardData.history.get(board) ?? [],
    },
    { boards: boardData.boards, today, messages: messagesFor(lang), withTrace: process.env.NODE_ENV !== "production" },
  );
  const headers = { "Cache-Control": "no-store", "Server-Timing": "timing" in reply ? `${boards}, ${reply.timing}` : boards };
  return Response.json(reply.body, { status: reply.status, headers });
}
