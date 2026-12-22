import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";

/** A client with the student's own session, so RLS limits it to their rows. Make a new one per request. */
export async function supabaseServer() {
  const env = serverEnv();
  const store = await cookies();
  await io(); // the client reads the clock, so it is only made for a real request, never for a prefetch
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages can't set cookies while rendering; src/proxy.ts has already refreshed the session.
        }
      },
    },
  });
}

/** The signed-in student's id, or null. The session's signature is checked, not just read. */
export async function currentUserId(db: Awaited<ReturnType<typeof supabaseServer>>): Promise<string | null> {
  const { data } = await db.auth.getClaims();
  return data?.claims.sub ?? null;
}
