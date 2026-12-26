import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { accountOf, type Account } from "@/core/google";
import { serverEnv } from "@/lib/env";

/** The cookies of a Google sign-in that isn't finished (src/lib/google/session.ts), and how long it may take. */
const WAITING = "ufuqly-google";
const WAITING_SECONDS = 15 * 60;

/** A client with the student's own session, so RLS limits it to their rows. Make a new one per request. */
export async function supabaseServer(whose: "student" | "google" = "student") {
  const waiting = whose === "google";
  const env = serverEnv();
  const store = await cookies();
  await io(); // the client reads the clock, so it is only made for a real request, never for a prefetch
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookieOptions: waiting ? { name: WAITING, httpOnly: true, secure: true } : undefined,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => store.set(name, value, waiting && options.maxAge ? { ...options, maxAge: WAITING_SECONDS } : options));
        } catch {
          // Pages can't set cookies while rendering; src/proxy.ts has already refreshed the session.
        }
      },
    },
  });
}

/** The signed-in student's id, or null. The session's signature is checked, not just read. */
export async function currentUserId(db: Awaited<ReturnType<typeof supabaseServer>>): Promise<string | null> {
  return (await currentAccount(db))?.id ?? null;
}

export async function currentAccount(db: Awaited<ReturnType<typeof supabaseServer>>): Promise<Account | null> {
  const { data } = await db.auth.getClaims();
  return accountOf(data?.claims);
}

/** Forgets a Google sign-in that isn't finished. */
export async function dropWaiting(): Promise<void> {
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith(WAITING)) store.delete(name);
}
