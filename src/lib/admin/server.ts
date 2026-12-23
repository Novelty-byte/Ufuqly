import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminOf } from "@/core/admin/access";
import { supabaseServer } from "@/lib/supabase/server";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(1),
});

/** Ignores RLS. Call it only after an admin check; `adminSession` does both. */
export function serviceDb(): SupabaseClient {
  const env = schema.safeParse(process.env);
  if (!env.success) throw new Error(`Missing or invalid server variables: ${env.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  return createClient(env.data.NEXT_PUBLIC_SUPABASE_URL, env.data.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type AdminSession = { admin: string; db: SupabaseClient };

/** The signed-in admin and the service-role client, or null for everyone else. Every admin page and action starts here. */
export async function adminSession(): Promise<AdminSession | null> {
  const { data } = await (await supabaseServer()).auth.getClaims();
  const admin = adminOf(data?.claims, process.env.ADMIN_EMAILS);
  return admin ? { admin, db: serviceDb() } : null;
}

export async function adminPage(): Promise<AdminSession> {
  return (await adminSession()) ?? redirect("/admin/login");
}

/** The site's own address: on Vercel the production one, whatever NEXT_PUBLIC_SITE_URL says. */
export function siteUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (host ? `https://${host}` : (process.env.NEXT_PUBLIC_SITE_URL ?? "")).replace(/\/+$/, "");
}
