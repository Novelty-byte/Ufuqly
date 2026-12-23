// GET /admin/auth?code=…: where the emailed sign-in link lands. It opens in the browser that asked for it.
import { NextResponse, type NextRequest } from "next/server";
import { isAdminEmail } from "@/core/admin/access";
import { serviceDb } from "@/lib/admin/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl), { headers: { "Cache-Control": "no-store" } });
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return to("/admin/login?error=link");
  const db = await supabaseServer();
  const { data, error } = await db.auth.exchangeCodeForSession(code);
  if (error || !data.user) return to("/admin/login?error=link");

  const { user } = data;
  if (user.is_anonymous || !user.email_confirmed_at || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) {
    await db.auth.signOut({ scope: "local" });
    return to("/admin/login?error=refused");
  }
  if (user.app_metadata.role !== "admin") {
    // The first sign-in. The refreshed session carries the role.
    const { error: failed } = await serviceDb().auth.admin.updateUserById(user.id, { app_metadata: { role: "admin" } });
    const fresh = failed ? null : await db.auth.refreshSession();
    if (!fresh || fresh.error) {
      console.error("admin role:", failed?.code ?? fresh?.error?.code);
      await db.auth.signOut({ scope: "local" });
      return to("/admin/login?error=failed");
    }
  }
  return to("/admin");
}
