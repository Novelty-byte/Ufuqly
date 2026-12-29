// GET /api/cron/reminders: Vercel Cron calls it once a day (vercel.json). It is the only route that uses the
// service-role key, and only after the CRON_SECRET check.
import { createClient } from "@supabase/supabase-js";
import { karachiToday } from "@/core/dates";
import { mailSettings, sendEmail } from "@/lib/email";
import { serverEnv } from "@/lib/env";
import { cronAllowed, optedIn, sendReminders } from "@/lib/reminders/run";

export const maxDuration = 300;

const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (!cronAllowed(request.headers.get("authorization"), process.env.CRON_SECRET)) return reply({ error: "unauthorized" }, 401);
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  let mail: ReturnType<typeof mailSettings>;
  try {
    mail = mailSettings();
    if (!serviceKey) throw new Error("missing SUPABASE_SERVICE_ROLE_KEY");
  } catch (e) {
    console.error("reminders:", (e as Error).message);
    return reply({ error: "not_configured" }, 503);
  }
  try {
    const { NEXT_PUBLIC_SUPABASE_URL, SERVER_RECORDS_KEY } = serverEnv();
    const db = createClient(NEXT_PUBLIC_SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await sendReminders({ db, serverKey: SERVER_RECORDS_KEY }, optedIn(db), {
      today: karachiToday(),
      siteUrl: mail.site,
      stopKey: SERVER_RECORDS_KEY,
      send: (email) => sendEmail(mail.env, email),
    });
    // A failed student is tried again tomorrow; the status shows it in Vercel's cron log.
    return reply(result, result.failed ? 500 : 200);
  } catch (e) {
    console.error("reminders:", (e as Error).message);
    return reply({ error: "unavailable" }, 503);
  }
}
