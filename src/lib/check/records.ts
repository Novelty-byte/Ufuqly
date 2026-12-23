// The records the scam check compares a post with: every verified scholarship and competition. Only a match's
// name, official link and entry fee ever leave the server.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { CheckRecord } from "@/core/check/match";
import { loadCompetitions } from "@/lib/compete/data";
import { serverEnv } from "@/lib/env";
import { planCandidates } from "@/lib/plan/data";

const CACHE_MS = 10 * 60 * 1000;
let cache: { at: number; rows: CheckRecord[] } | null = null;

/** Cached for 10 minutes per server instance: the rows change once a week. */
export async function loadCheckRecords(now = Date.now()): Promise<CheckRecord[]> {
  if (cache && now - cache.at < CACHE_MS) return cache.rows;
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const [scholarships, competitions] = await Promise.all([planCandidates({ db, serverKey: env.SERVER_RECORDS_KEY }, ["bachelors", "masters", "both"]), loadCompetitions(now)]);
  const rows: CheckRecord[] = [
    ...scholarships.map((r) => ({ id: r.id, kind: "scholarship" as const, name: r.name, provider: r.provider, url: r.official_url, lastChecked: r.last_checked, country: r.country })),
    ...competitions.map((r) => ({ id: r.id, kind: "competition" as const, name: r.name, provider: r.runBy ?? "", url: r.officialUrl, lastChecked: r.lastChecked, country: r.country, fee: r.entryFee })),
  ];
  cache = { at: now, rows };
  return rows;
}
