import "server-only";
// GradBuddy's caches in the database: the student's own answers through their session (RLS), and the
// colleges' lists, the same for everyone, through the server-key functions.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CollegeCost } from "@/core/gradbuddy";
import { serverEnv } from "@/lib/env";
import { collegeCost, gradbuddyEnv, type CostQuery, type CostStore } from "./service";

function check<T>(what: string, result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${what}: ${result.error.code ?? ""} ${result.error.message}`);
  return result.data;
}

function costStore(db: SupabaseClient, student: string): CostStore {
  const p_key = serverEnv().SERVER_RECORDS_KEY;
  return {
    async list(path) {
      const [row] = check("gradbuddy_list", await db.rpc("gradbuddy_list", { p_key, p_path: path })) as { etag: string | null; body: unknown; fetched_at: string }[];
      return row ? { etag: row.etag, body: row.body, at: Date.parse(row.fetched_at) } : null;
    },
    async saveList(path, etag, body) {
      check("save_gradbuddy_list", await db.rpc("save_gradbuddy_list", { p_key, p_path: path, p_etag: etag, p_body: body }));
    },
    async answer(key) {
      const row = check("gradbuddy_cache", await db.from("gradbuddy_cache").select("response, fetched_at").eq("profile_id", student).eq("request_hash", key).maybeSingle());
      return row ? { body: row.response, at: Date.parse(row.fetched_at) } : null;
    },
    async saveAnswer(unitid, key, body) {
      const row = { profile_id: student, college_unitid: unitid, request_hash: key, response: body, fetched_at: new Date().toISOString() };
      check("gradbuddy_cache", await db.from("gradbuddy_cache").upsert(row, { onConflict: "profile_id,request_hash" }));
    },
  };
}

/** One college's cost for the signed-in student. Callers check first that the college is in their plan. */
export function studentCost(db: SupabaseClient, student: string, query: CostQuery): Promise<CollegeCost | null> {
  return collegeCost(query, { store: costStore(db, student), env: gradbuddyEnv(), fetch });
}
