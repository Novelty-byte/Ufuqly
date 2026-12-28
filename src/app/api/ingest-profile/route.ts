// POST /api/ingest-profile: saves the chat's facts as the student's `profiles` row after "Looks right".
// It writes with the student's own session, so RLS allows only their own row.
import { karachiToday } from "@/core/dates";
import { loadBoardData } from "@/lib/chat/data";
import { ingestProfile } from "@/lib/profile/ingest";
import { currentUserId, keepSession, supabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    const db = await supabaseServer();
    const [boardData, userId] = await Promise.all([loadBoardData(db), currentUserId(db)]);
    const reply = await ingestProfile(
      body,
      {
        userId,
        getHistory: async (board) => boardData.history.get(board) ?? [],
        save: async (profile) => {
          const { error } = await db.from("profiles").upsert(profile);
          if (error) throw new Error(`profiles: ${error.code} ${error.message}`);
          await keepSession();
        },
      },
      { boards: boardData.boards, today: karachiToday() },
    );
    return Response.json(reply.body, { status: reply.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("ingest profile:", (e as Error).message);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
