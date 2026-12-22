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
  });
  const { data } = await db.auth.getUser();
  if (data.user) return;
  const { error } = await db.auth.signInAnonymously();
  if (error) throw error;
}
