// Refreshes the student's session before a page that reads it renders, because pages can't set cookies.
// Without this, an expired session would be refreshed during rendering and the new one lost.
// Under /admin it also turns away everyone who isn't an admin; the pages and actions check again themselves.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminOf } from "@/core/admin/access";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, {
    cookieOptions: { secure: request.nextUrl.protocol === "https:" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all, headers) => {
        all.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        all.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  const { data } = await db.auth.getClaims();
  const path = request.nextUrl.pathname;
  if (path.startsWith("/admin") && path !== "/admin/login" && path !== "/admin/auth" && !adminOf(data?.claims, process.env.ADMIN_EMAILS)) {
    if (request.method !== "GET" && request.method !== "HEAD") return new NextResponse(null, { status: 403 });
    const refused = NextResponse.redirect(new URL("/admin/login", request.url));
    response.cookies.getAll().forEach((cookie) => refused.cookies.set(cookie));
    return refused;
  }
  return response;
}

export const config = { matcher: ["/plan/:path*", "/s/:path*", "/us/:path*", "/c/:path*", "/saved", "/settings", "/compete", "/admin/:path*"] };
