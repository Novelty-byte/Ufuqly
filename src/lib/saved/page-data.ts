// The saved items with their dates, as they are now. For the saved page, and for the PDF and the calendar after it.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SavedEstimate } from "@/core/plan";
import { savedPage, type SavedKind, type SavedPage } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import { loadCompetitions } from "@/lib/compete/data";
import { serverEnv } from "@/lib/env";
import { planRecords } from "@/lib/plan/data";
import { loadSaved } from "./data";

/** `student`: null for a browser without an account, which has nothing saved. A student without a plan has no estimate. */
export async function loadSavedPage(db: SupabaseClient, student: string | null, today: IsoDate): Promise<SavedPage> {
  if (!student) return savedPage({ rows: [], records: [], competitions: [], estimate: null, today });
  const [rows, plan] = await Promise.all([loadSaved(db, student), db.from("plans").select("result_estimate").eq("profile_id", student).maybeSingle()]);
  if (plan.error) throw new Error(`plans: ${plan.error.code} ${plan.error.message}`);
  const ids = (kind: SavedKind) => rows.filter((r) => r.kind === kind && !r.removed).map((r) => r.id);
  const [records, competitions] = await Promise.all([planRecords({ db, serverKey: serverEnv().SERVER_RECORDS_KEY }, ids("scholarship")), ids("competition").length > 0 ? loadCompetitions() : []]);
  return savedPage({ rows, records, competitions, estimate: (plan.data?.result_estimate as SavedEstimate | null | undefined) ?? null, today });
}
