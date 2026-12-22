// GET /api/cron/reminders: Vercel Cron calls it once a day (vercel.json). It is the only route that uses the
// service-role key, and only after the CRON_SECRET check.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { karachiToday } from "@/core/dates";
import { sendEmail } from "@/lib/email";
import { serverEnv } from "@/lib/env";
import { cronAllowed, optedIn, sendReminders } from "@/lib/reminders/run";

export const maxDuration = 300;

const value = z.string().trim().min(1);
const schema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: value,
  BREVO_API_KEY: value,
  EMAIL_FROM_ADDRESS: z.string().trim().pipe(z.email()),
  EMAIL_FROM_NAME: z.string().optional().transform((v) => v?.trim() || "Ufuqly"),
  // On Vercel the site's own address, whatever NEXT_PUBLIC_SITE_URL says.
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().trim().optional(),
});

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (!cronAllowed(request.headers.get("authorization"), process.env.CRON_SECRET)) return reply({ error: "unauthorized" }, 401);
  const env = schema.safeParse(process.env);
  const site = env.data?.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.data.VERCEL_PROJECT_PRODUCTION_URL}` : env.data?.NEXT_PUBLIC_SITE_URL;
  if (!env.success || !site) {
    console.error("reminders: missing or invalid variables:", env.error?.issues.map((i) => i.path.join(".")).join(", ") ?? "NEXT_PUBLIC_SITE_URL");
    return reply({ error: "not_configured" }, 503);
  }
  try {
    const { NEXT_PUBLIC_SUPABASE_URL, SERVER_RECORDS_KEY } = serverEnv();
    const db = createClient(NEXT_PUBLIC_SUPABASE_URL, env.data.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const from = { apiKey: env.data.BREVO_API_KEY, from: { email: env.data.EMAIL_FROM_ADDRESS, name: env.data.EMAIL_FROM_NAME } };
    const result = await sendReminders({ db, serverKey: SERVER_RECORDS_KEY }, optedIn(db), {
      today: karachiToday(),
      siteUrl: site.replace(/\/+$/, ""),
      stopKey: SERVER_RECORDS_KEY,
      send: (email) => sendEmail(from, email),
    });
    // A failed student is tried again tomorrow; the status shows it in Vercel's cron log.
    return reply(result, result.failed ? 500 : 200);
  } catch (e) {
    console.error("reminders:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
