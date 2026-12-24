import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { TABLE, type Kind, type Values } from "@/core/admin/record";
import { officialDomains } from "@/core/check/links";
import { karachiToday } from "@/core/dates";

// What the admin pages read, always with the client `adminSession` gives after its check.

function rows<T>(what: string, r: { data: unknown; error: { code: string } | null }): T {
  if (r.error) throw new Error(`${what}: ${r.error.code}`);
  return r.data as T;
}

export type QueueRow = { id: string; kind: Kind; change_type: "new" | "changed" | "possible_duplicate"; name: string | null; source_url: string; status: "pending" | "skipped"; created_at: string };

export async function loadQueue(db: SupabaseClient): Promise<QueueRow[]> {
  return rows("review_queue", await db.from("review_queue").select("id, kind, change_type, name:extracted_json->>name, source_url, status, created_at").in("status", ["pending", "skipped"]).order("created_at", { ascending: false }));
}

export type QueueItem = QueueRow & { raw_markdown: string | null; extracted_json: Values; match_key: string; live_record_id: string | null };

export async function loadItem(db: SupabaseClient, id: string) {
  const item = rows<QueueItem | null>("review_queue", await db.from("review_queue").select("*").eq("id", id).in("status", ["pending", "skipped"]).maybeSingle());
  if (!item) return null;
  const [live, known] = await Promise.all([item.live_record_id ? loadRecord(db, item.kind, item.live_record_id) : null, knownDomains(db)]);
  return { item, live, known };
}

export async function loadRecord(db: SupabaseClient, kind: Kind, id: string): Promise<Values | null> {
  return rows(TABLE[kind], await db.from(TABLE[kind]).select("*").eq("id", id).maybeSingle());
}

/** The domains of our records, for the "not an official domain" warning. */
async function knownDomains(db: SupabaseClient): Promise<Set<string>> {
  const all = await Promise.all(Object.values(TABLE).map((table) => db.from(table).select("official_url")));
  return officialDomains(all.flatMap((r) => rows<{ official_url: string }[]>("official_url", r).map((x) => x.official_url)));
}

export type RecordRow = { id: string; kind: Kind; name: string; by: string | null; country: string; deadline: string | null; official_url: string; needs_recheck: boolean; last_checked: string; checked_by: string | null };

/** Every live record, the ones that need a recheck first. */
export async function loadRecords(db: SupabaseClient): Promise<RecordRow[]> {
  const columns = "id, name, country, deadline, official_url, needs_recheck, last_checked, checked_by, verified";
  const [scholarships, competitions] = await Promise.all([
    db.from("scholarships").select(`${columns}, by:provider`),
    db.from("competitions").select(`${columns}, by:run_by`),
  ]);
  return [
    ...rows<Omit<RecordRow, "kind">[]>("scholarships", scholarships).map((r) => ({ ...r, kind: "scholarship" as const })),
    ...rows<Omit<RecordRow, "kind">[]>("competitions", competitions).map((r) => ({ ...r, kind: "competition" as const })),
  ].sort((a, b) => Number(b.needs_recheck) - Number(a.needs_recheck) || a.name.localeCompare(b.name));
}

export type BoardRow = Values & { id: number; board: string; region: string | null; year: number; exam: string; student_group: string; status: string; result_date: string | null };

export async function loadBoards(db: SupabaseClient): Promise<BoardRow[]> {
  return rows("board_result_history", await db.from("board_result_history").select("*").order("board").order("year", { ascending: false }).order("exam").order("student_group"));
}

export type BoardFind = { id: string; label: string; boards: string[]; exam: string; year: number; result_date: string; quote: string; source_url: string };

/** Result dates the weekly search found, waiting for an admin. */
export async function loadBoardFinds(db: SupabaseClient): Promise<BoardFind[]> {
  return rows("board_date_finds", await db.from("board_date_finds").select("id, label, boards, exam, year, result_date, quote, source_url").eq("status", "pending").order("label").order("exam", { ascending: false }).order("result_date"));
}

/** Board pages the pipeline saw change in the last 8 days: it runs weekly, and board dates are entered by hand. */
export async function loadChangedBoardPages(db: SupabaseClient): Promise<{ id: number; name: string; url: string; last_changed: string }[]> {
  const since = new Date(Date.now() - 8 * 86_400_000).toISOString();
  return rows("source_pages", await db.from("source_pages").select("id, name, url, last_changed").eq("kind", "board").eq("active", true).gte("last_changed", since).order("last_changed", { ascending: false }));
}

export const SPOT_CHECKS = 20;
export type SpotRow = RecordRow & { marked: "spot_match" | "spot_mismatch" | null };

/** Twenty approved records picked by the round's number, so marking one doesn't shuffle the rest. */
export async function loadSpotCheck(db: SupabaseClient, round: number): Promise<SpotRow[]> {
  const place = (id: string) => createHash("sha256").update(`${round}:${id}`).digest("hex");
  const picked = (await loadRecords(db)).map((r) => ({ r, at: place(r.id) })).sort((a, b) => a.at.localeCompare(b.at)).slice(0, SPOT_CHECKS).map((x) => x.r);
  const marks = rows<{ row_id: string; action: "spot_match" | "spot_mismatch" }[]>(
    "admin_log",
    await db.from("admin_log").select("row_id, action").in("row_id", picked.map((r) => r.id)).in("action", ["spot_match", "spot_mismatch"]).gte("at", `${karachiToday()}T00:00:00+05:00`).order("at"),
  );
  const last = new Map(marks.map((m) => [m.row_id, m.action]));
  return picked.map((r) => ({ ...r, marked: last.get(r.id) ?? null }));
}
