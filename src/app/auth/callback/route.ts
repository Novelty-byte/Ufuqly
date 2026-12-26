// GET /auth/callback: where Google sends the student back to. It opens in the browser that asked, or not at all.
import { NextResponse, type NextRequest } from "next/server";
import { arrive } from "@/lib/google/session";
import { currentUserId, dropWaiting, supabaseServer } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl), { headers: { "Cache-Control": "no-store" } });
  /** The page they came from. */
  const back = async (note = "") => {
    const student = searchParams.get("from") === "start" ? null : await currentUserId(await supabaseServer());
    return to(`${student ? `/plan/${student}` : "/start"}${note}`);
  };
  if (searchParams.get("error") === "access_denied") return back(); // they changed their mind
  try {
    const waiting = await supabaseServer("google");
    const { error } = await waiting.auth.exchangeCodeForSession(searchParams.get("code") ?? "");
    if (error) throw new Error(`code: ${error.code}`);
    return to(await arrive(waiting));
  } catch (e) {
    console.error("Google sign-in:", (e as Error).message, searchParams.get("error_code") ?? "");
    await dropWaiting();
    return back("?google=failed");
  }
}
