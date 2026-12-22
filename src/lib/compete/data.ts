// Every verified competition, for /compete and the scam check. The rows come through a server-key function and
// stay on the server: /api/competitions sends one page at a time.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { CompetitionRecord } from "@/core/chat/records";
import { competitionRow, toCompetition } from "@/lib/chat/data";
import { serverEnv } from "@/lib/env";

const CACHE_MS = 10 * 60 * 1000;
let cache: { at: number; rows: CompetitionRecord[] } | null = null;

/** Cached for 10 minutes per server instance: the rows change once a week. */
export async function loadCompetitions(now = Date.now()): Promise<CompetitionRecord[]> {
  if (cache && now - cache.at < CACHE_MS) return cache.rows;
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("competition_list", { p_key: env.SERVER_RECORDS_KEY });
  if (error) throw new Error(`competition_list: ${error.code} ${error.message}`);
  cache = { at: now, rows: z.array(competitionRow).parse(data).map(toCompetition) };
  return cache.rows;
}
