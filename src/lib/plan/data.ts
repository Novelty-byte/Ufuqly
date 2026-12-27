// Database reads and the one write of the plan. The student's own rows go through their session (RLS);
// records come through the server-key functions of supabase/migrations/20261222085638_plan_records.sql and 20261222175358_us_path_and_reminders.sql.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ProfileColumns } from "@/core/chat/profile";
import { hideEmail } from "@/core/google";
import type { ScholarshipRecord } from "@/core/chat/records";
import { inChosenCountries, sharedPlan, type buildPlan, type PlanCompetition, type PlanRecord, type SavedEstimate, type SavedItem, type SharedPlan } from "@/core/plan";
import type { CalendarChoices } from "@/core/ics";
import type { TodoDone } from "@/core/todo";
import type { IsoDate } from "@/core/types";
import { classesText, coverageOf, scholarshipRow } from "@/lib/chat/data";

export type PlanDb = { db: SupabaseClient; serverKey: string };

const PROFILE_COLUMNS = "board, student_group, stage, marks_basis, marks_pct, cgpa, is_pakistani, birth_year, expected_result_month, budget_pkr, countries, fields, tests";

function check<T>(what: string, result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${what}: ${result.error.code ?? ""} ${result.error.message}`);
  return result.data;
}

export async function loadProfile(db: SupabaseClient, id: string): Promise<ProfileColumns | null> {
  return check("profiles", await db.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle()) as ProfileColumns | null;
}

/** Null without a profile. The address the reminders go to is partly hidden, because students share phones. */
export async function loadReminderEmail(db: SupabaseClient, id: string): Promise<{ email: string | null } | null> {
  const row = check("profiles", await db.from("profiles").select("email, email_opt_in").eq("id", id).maybeSingle()) as { email: string | null; email_opt_in: boolean } | null;
  return row && { email: row.email_opt_in && row.email ? hideEmail(row.email) : null };
}

// only plan_records returns the college's id: the matcher doesn't need it
const planRow = scholarshipRow.extend({ college_unitid: z.string().nullable().default(null) });
const toRecords = (data: unknown): PlanRecord[] => z.array(planRow).parse(data).map((r) => ({ ...r, coverage: coverageOf(r.coverage) }));

/** Every record at these levels, for the matcher only: a student is sent their shortlist, never this list. */
export async function planCandidates({ db, serverKey }: PlanDb, levels: readonly string[]): Promise<PlanRecord[]> {
  return toRecords(check("plan_candidates", await db.rpc("plan_candidates", { p_key: serverKey, p_levels: levels })));
}

/** What plan_records takes at once. */
const RECORDS_MAX = 20;

/** The records with these ids, as they are now. One that is no longer verified is left out. */
export async function planRecords({ db, serverKey }: PlanDb, ids: readonly string[]): Promise<PlanRecord[]> {
  const parts = Array.from({ length: Math.ceil(ids.length / RECORDS_MAX) }, (_, i) => ids.slice(i * RECORDS_MAX, (i + 1) * RECORDS_MAX));
  return (await Promise.all(parts.map(async (p_ids) => toRecords(check("plan_records", await db.rpc("plan_records", { p_key: serverKey, p_ids })))))).flat();
}

const competitionRow = z.object({
  id: z.string(),
  name: z.string(),
  tier: z.string(),
  subject: z.string().nullable(),
  eligibility: z.object({ classes: z.unknown().optional(), max_age: z.number().nullable().optional() }).nullable(),
  deadline: z.string(),
  official_url: z.string(),
});

export async function planCompetitions({ db, serverKey }: PlanDb): Promise<PlanCompetition[]> {
  const rows = z.array(competitionRow).parse(check("plan_competitions", await db.rpc("plan_competitions", { p_key: serverKey })));
  return rows.map(({ eligibility, ...c }) => ({ ...c, classes: classesText(eligibility?.classes), max_age: eligibility?.max_age ?? null }));
}

/** Saves the plan over the student's last one. The share link, the calendar choices and the to-do ticks stay the same. */
export async function savePlan(db: SupabaseClient, id: string, plan: ReturnType<typeof buildPlan>): Promise<void> {
  check("plans", await db.from("plans").upsert({ profile_id: id, generated_at: new Date().toISOString(), ...plan }, { onConflict: "profile_id" }));
}

export type PlanSummary = Pick<ProfileColumns, "board" | "student_group" | "stage"> & { scholarships: number; madeAt: string };

/** Enough of a student's own plan to tell it from another. */
export async function loadPlanSummary(db: SupabaseClient, id: string): Promise<PlanSummary | null> {
  const [profile, plan] = await Promise.all([loadProfile(db, id), db.from("plans").select("items, generated_at").eq("profile_id", id).maybeSingle()]);
  const row = check("plans", plan) as { items: SavedItem[]; generated_at: string } | null;
  return profile && row && { board: profile.board, student_group: profile.student_group, stage: profile.stage, scholarships: inChosenCountries(row.items).length, madeAt: row.generated_at };
}

/** A plan that moved to a Google account is still found at its old address: this is where it is now. */
export async function planMovedTo(db: SupabaseClient, old: string): Promise<string | null> {
  if (!z.uuid().safeParse(old).success) return null;
  const row = check("moved_plans", await db.from("moved_plans").select("new_id").eq("old_id", old).maybeSingle()) as { new_id: string } | null;
  return row?.new_id ?? null;
}

export type OwnPlan = { shareToken: string; items: SavedItem[]; estimate: SavedEstimate; records: PlanRecord[]; choices: CalendarChoices; /** Ticked off in the to-do lists. */ todo: TodoDone };

/** The signed-in student's saved plan with its records as they are now, or null when there is none. */
export async function loadPlan(at: PlanDb, id: string): Promise<OwnPlan | null> {
  const row = check("plans", await at.db.from("plans").select("items, result_estimate, share_token, calendar_choices, todo_done").eq("profile_id", id).maybeSingle()) as {
    items: SavedItem[];
    result_estimate: SavedEstimate | null;
    share_token: string;
    calendar_choices: CalendarChoices;
    todo_done: TodoDone;
  } | null;
  if (!row?.result_estimate) return null;
  const items = inChosenCountries(row.items);
  return { shareToken: row.share_token, items, estimate: row.result_estimate, records: await planRecords(at, items.map((i) => i.id)), choices: row.calendar_choices, todo: row.todo_done };
}

/** What a shared link shows, or null when the token isn't a plan's. */
export async function loadSharedPlan(at: PlanDb, token: string, today: IsoDate): Promise<SharedPlan | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const rows = check("shared_plan", await at.db.rpc("shared_plan", { p_key: at.serverKey, p_token: token })) as { items: SavedItem[]; result_estimate: SavedEstimate | null }[];
  const row = rows[0];
  if (!row?.result_estimate) return null;
  const items = inChosenCountries(row.items);
  return sharedPlan(items, row.result_estimate, await planRecords(at, items.map((i) => i.id)), today);
}

/** A plan's record as the chat's cards and Gemini's second call take it. */
export const toChatRecord = (r: PlanRecord): ScholarshipRecord => ({
  kind: "scholarship",
  id: r.id,
  name: r.name,
  provider: r.provider,
  country: r.country,
  level: r.level,
  coverage: r.coverage,
  deadline: r.deadline,
  deadlineVaries: r.deadline_varies,
  resultRule: r.result_rule,
  minPct: r.min_pct,
  ageMax: r.age_max,
  groupsAllowed: r.groups_allowed,
  fieldsOfStudy: r.fields_of_study,
  testsNeeded: r.tests_needed,
  officialUrl: r.official_url,
  freeToApply: r.free_to_apply,
  lastChecked: r.last_checked,
});
