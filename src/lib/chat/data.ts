// Database reads for the chat: the board list and result dates (public table), and the record lookup
// through the server-key-gated functions. Server-only callers pass the key; it is never sent to browsers.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { BoardOption } from "@/core/chat/flow";
import type { ChatRecord, CompetitionRecord } from "@/core/chat/records";
import { COVERAGE_ITEMS, type BoardResultRow, type Coverage } from "@/core/types";

// The order board chips are shown in.
const REGION_ORDER = [
  "Federal (incl. Gilgit-Baltistan)",
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Azad Kashmir",
  "Private (national)",
  "Private (Sindh)",
  "International",
];
const CACHE_MS = 10 * 60 * 1000;

export type BoardData = { boards: BoardOption[]; history: Map<string, BoardResultRow[]> };

const historyRow = z.object({
  board: z.string(),
  region: z.string().nullable(),
  exam: z.string(),
  year: z.number(),
  student_group: z.string(),
  status: z.string(),
  exam_end: z.string().nullable(),
  result_date: z.string().nullable(),
});

let cache: { at: number; data: BoardData } | null = null;

/** Boards and their result history, cached for 10 minutes per server instance. */
export async function loadBoardData(db: SupabaseClient, now = Date.now()): Promise<BoardData> {
  if (cache && now - cache.at < CACHE_MS) return cache.data;
  const { data, error, status } = await db.from("board_result_history").select("board, region, exam, year, student_group, status, exam_end, result_date");
  if (error) throw Object.assign(new Error(`board_result_history: ${error.message}`), { code: error.code || `http_${status}` });
  const rows = z.array(historyRow).parse(data);
  const history = new Map<string, BoardResultRow[]>();
  const regions = new Map<string, string>();
  for (const r of rows) {
    regions.set(r.board, r.region ?? "");
    history.set(r.board, [...(history.get(r.board) ?? []), r as unknown as BoardResultRow]);
  }
  const rank = (region: string) => (REGION_ORDER.indexOf(region) + REGION_ORDER.length + 1) % (REGION_ORDER.length + 1);
  const boards = [...regions]
    .map(([name, region]) => ({ name, region }))
    .sort((a, b) => rank(a.region) - rank(b.region) || a.name.localeCompare(b.name));
  cache = { at: now, data: { boards, history } };
  return cache.data;
}

export const scholarshipRow = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string(),
  country: z.string(),
  level: z.enum(["bachelors", "masters", "both"]),
  coverage: z.record(z.string(), z.unknown()).nullable(),
  deadline: z.string().nullable(),
  deadline_varies: z.boolean(),
  result_rule: z.string(),
  min_pct: z.coerce.number().nullable(),
  age_max: z.number().nullable(),
  groups_allowed: z.string().nullable(),
  fields_of_study: z.string().nullable(),
  tests_needed: z.string().nullable(),
  official_url: z.string(),
  free_to_apply: z.boolean().nullable(),
  last_checked: z.string(),
});

export const competitionRow = z.object({
  id: z.string(),
  name: z.string(),
  tier: z.string(),
  subject: z.string().nullable(),
  run_by: z.string().nullable(),
  country: z.string(),
  mode: z.string(),
  eligibility: z.object({ classes: z.unknown().optional(), max_age: z.number().nullable().optional() }).passthrough().nullable(),
  open_date: z.string().nullable(),
  deadline: z.string(),
  contest_dates: z.string().nullable(),
  entry_fee: z.string().nullable(),
  leads_to: z.string().nullable(),
  official_url: z.string(),
  last_checked: z.string(),
});

const COVERAGE_VALUES = new Set(["yes", "partly", "no", "not_stated"]);
export function coverageOf(raw: Record<string, unknown> | null): Coverage {
  const coverage: Coverage = {};
  for (const item of COVERAGE_ITEMS) {
    const v = raw?.[item];
    if (typeof v === "string" && COVERAGE_VALUES.has(v)) coverage[item] = v as Coverage[typeof item];
  }
  return coverage;
}

export const classesText = (v: unknown): string | null =>
  Array.isArray(v) ? (v.length ? v.join(", ") : null) : typeof v === "string" && v ? v : typeof v === "number" ? String(v) : null;

export const toCompetition = (r: z.infer<typeof competitionRow>): CompetitionRecord => ({
  kind: "competition",
  id: r.id,
  name: r.name,
  tier: r.tier,
  subject: r.subject,
  runBy: r.run_by,
  country: r.country,
  mode: r.mode,
  classes: classesText(r.eligibility?.classes),
  maxAge: r.eligibility?.max_age ?? null,
  openDate: r.open_date,
  deadline: r.deadline,
  contestDates: r.contest_dates,
  entryFee: r.entry_fee,
  leadsTo: r.leads_to,
  officialUrl: r.official_url,
  lastChecked: r.last_checked,
});

/** Up to 3 verified records whose name matches the query: scholarships first, then competitions. */
export async function lookupRecords(db: SupabaseClient, serverKey: string, query: string, levels: readonly string[]): Promise<ChatRecord[]> {
  if (!query.trim()) return [];
  const [s, c] = await Promise.all([
    db.rpc("shortlist", { p_key: serverKey, p_query: query, p_levels: levels }),
    db.rpc("competition_lookup", { p_key: serverKey, p_query: query }),
  ]);
  if (s.error) throw new Error(`shortlist: ${s.error.message}`);
  if (c.error) throw new Error(`competition_lookup: ${c.error.message}`);
  const scholarships: ChatRecord[] = z
    .array(scholarshipRow)
    .parse(s.data)
    .map((r) => ({
      kind: "scholarship",
      id: r.id,
      name: r.name,
      provider: r.provider,
      country: r.country,
      level: r.level,
      coverage: coverageOf(r.coverage),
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
    }));
  const competitions: ChatRecord[] = z.array(competitionRow).parse(c.data).map(toCompetition);
  return [...scholarships, ...competitions].slice(0, 3);
}
