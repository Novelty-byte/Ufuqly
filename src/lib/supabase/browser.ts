// The browser's Supabase client. It only signs the student in: rows are written by the server routes.
import { createBrowserClient } from "@supabase/ssr";

/**
 * Makes sure this browser has a session, signing in anonymously the first time. This runs in the
 * browser, not on the server: Supabase limits anonymous sign-ins per IP address, and every student
 * would share the server's.
 */
export async function ensureSession(): Promise<void> {
  const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string, {
    cookieOptions: { secure: window.location.protocol === "https:" },
    auth: { autoRefreshToken: false }, // the server refreshes it (src/proxy.ts), so its cookie lasts: see keepSession
  });
  const { data, error: unknown } = await db.auth.getUser();
  if (data.user) return;
  // A new account takes the place of the one that holds the student's plan. So when the request itself failed, stop here.
  if (unknown && (!unknown.status || unknown.status === 429 || unknown.status >= 500)) throw unknown;
  const { error } = await db.auth.signInAnonymously();
  if (error) throw error;
}
