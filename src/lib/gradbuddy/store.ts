import "server-only";
// GradBuddy's caches in the database: the student's own answers through their session (RLS), and what is the
// same for everyone, the colleges' lists and a visitor's answers, through the server-key functions.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CollegeCost } from "@/core/gradbuddy";
import type { FieldKey } from "@/core/requirements";
import { serverEnv } from "@/lib/env";
import { collegeCost, gradbuddyEnv, type CostQuery, type CostStore } from "./service";

function check<T>(what: string, result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${what}: ${result.error.code ?? ""} ${result.error.message}`);
  return result.data;
}

function lists(db: SupabaseClient): Pick<CostStore, "list" | "saveList"> {
  const p_key = serverEnv().SERVER_RECORDS_KEY;
  return {
    async list(path) {
      const [row] = check("gradbuddy_list", await db.rpc("gradbuddy_list", { p_key, p_path: path })) as { etag: string | null; body: unknown; fetched_at: string }[];
      return row ? { etag: row.etag, body: row.body, at: Date.parse(row.fetched_at) } : null;
    },
    async saveList(path, etag, body) {
      check("save_gradbuddy_list", await db.rpc("save_gradbuddy_list", { p_key, p_path: path, p_etag: etag, p_body: body }));
    },
  };
}

function costStore(db: SupabaseClient, student: string): CostStore {
  return {
    ...lists(db),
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

/** One college's cost for the signed-in student. Callers check first that the college is one of ours (./open.ts). */
export function studentCost(db: SupabaseClient, student: string, query: CostQuery): Promise<CollegeCost | null> {
  return collegeCost(query, { store: costStore(db, student), env: gradbuddyEnv(), fetch });
}

/** What a visitor's costs are worked out for: one subject for every college, so they can be compared. `us.index.pay` in the messages names it. */
export const OPEN_FIELD: FieldKey = "computer_science";

/** The same for a visitor without a plan. `until`: when to stop waiting for GradBuddy. */
export function openCost(db: SupabaseClient, query: Omit<CostQuery, "fields">, until?: AbortSignal): Promise<CollegeCost | null> {
  const { list, saveList } = lists(db);
  const store: CostStore = { list, saveList, answer: (key) => list(`open/${key}`), saveAnswer: (_unitid, key, body) => saveList(`open/${key}`, null, body) };
  const ask: typeof fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.any([init?.signal, until].filter((s) => s != null)) });
  return collegeCost({ ...query, fields: [OPEN_FIELD] }, { store, env: gradbuddyEnv(), fetch: ask });
}
