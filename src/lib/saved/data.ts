// The student's saved items (supabase/migrations/20261225211000_saved_items.sql), read with their own session (RLS).
// Only ids are stored: names and dates come from the records each time, so a corrected deadline shows at once.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanRecord } from "@/core/plan";
import type { SavedKind, SavedRow } from "@/core/saved";
import { planRecords, type PlanDb } from "@/lib/plan/data";

/** Newest first, with the removed ones. */
export async function loadSaved(db: SupabaseClient, student: string): Promise<SavedRow[]> {
  const { data, error } = await db.from("saved_items").select("entity_type, entity_id, saved_at, removed_at").eq("user_id", student).order("saved_at", { ascending: false });
  if (error) throw new Error(`saved_items: ${error.code} ${error.message}`);
  return data.map((r) => ({ kind: r.entity_type as SavedKind, id: r.entity_id as string, savedAt: r.saved_at as string, removed: r.removed_at !== null }));
}

export const isSaved = (rows: readonly SavedRow[], kind: SavedKind, id: string): boolean => rows.some((r) => r.kind === kind && r.id === id && !r.removed);

/** Scholarships the student saved that aren't in the plan now, because their details changed. Their pages still open, also after "Remove". */
export async function savedOutsidePlan(at: PlanDb, rows: readonly SavedRow[], plan: { items: readonly { id: string }[] }): Promise<PlanRecord[]> {
  return planRecords(at, rows.filter((r) => r.kind === "scholarship" && !plan.items.some((i) => i.id === r.id)).map((r) => r.id));
}
