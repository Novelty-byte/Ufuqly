// The GradBuddy calls (docs/gradbuddy.md, "Errors"), kept apart from the route so they can be tested with a
// fake fetch and store. Two caches: the college's own list for a day, then asked for again with its ETag,
// and each student's answers for a week.
import { createHash } from "node:crypto";
import { z } from "zod";
import { collegeSchema, costSchema, matchMajor, planRequest, toCost, type CollegeCost } from "@/core/gradbuddy";
import type { FieldKey } from "@/core/requirements";

const optional = z.string().optional().transform((v) => v?.trim() || undefined);
const envSchema = z.object({
  GRADBUDDY_API_URL: optional.transform((v) => v ?? "https://plan.gradbuddy.io/v1/plan"),
  GRADBUDDY_USER_AGENT: optional.transform((v) => v ?? "Ufuqly/0.1 (Cosmo Hacks 2026 project)"),
  /** Our app's name, so GradBuddy knows who is calling. Missing, empty and blank all mean "no partner". */
  GRADBUDDY_PARTNER_ID: optional,
});
export type GradbuddyEnv = { url: string; userAgent: string; partner: string | undefined };

export function gradbuddyEnv(source: Record<string, string | undefined> = process.env): GradbuddyEnv {
  const env = envSchema.parse(source);
  return { url: env.GRADBUDDY_API_URL, userAgent: env.GRADBUDDY_USER_AGENT, partner: env.GRADBUDDY_PARTNER_ID };
}

const DAY = 86_400_000;
const LIST_MS = DAY;
const ANSWER_MS = 7 * DAY;
/** Longest wait before the one retry; a longer `Retry-After` shows the fallback card instead. */
const MAX_WAIT_S = 4;

export type Saved = { body: unknown; at: number };
export type CostStore = {
  list(path: string): Promise<(Saved & { etag: string | null }) | null>;
  saveList(path: string, etag: string | null, body: unknown): Promise<void>;
  answer(key: string): Promise<Saved | null>;
  saveAnswer(unitid: string, key: string, body: CollegeCost): Promise<void>;
};
export type CostDeps = { store: CostStore; env: GradbuddyEnv; fetch: typeof fetch; now?: number; wait?: (ms: number) => Promise<void> };
export type CostQuery = { unitid: string; fields: readonly FieldKey[]; campusJob: boolean };

/** `gradbuddy_cache.request_hash`: everything about the student and the college that decides the request. */
export function answerKey({ unitid, fields, campusJob }: CostQuery, partner?: string): string {
  return createHash("sha256").update(JSON.stringify([1, unitid, fields, campusJob, partner ?? null])).digest("hex");
}

async function loadCollege(unitid: string, { store, env, fetch, now = Date.now() }: CostDeps) {
  const path = `/v1/colleges/${unitid}`;
  const saved = await store.list(path);
  if (saved && now - saved.at < LIST_MS) return collegeSchema.parse(saved.body);
  try {
    const headers: Record<string, string> = { "user-agent": env.userAgent };
    if (saved?.etag) headers["if-none-match"] = saved.etag;
    const response = await fetch(new URL(path, env.url), { headers, signal: AbortSignal.timeout(8_000) });
    if (response.status === 304 && saved) {
      await store.saveList(path, saved.etag, saved.body);
      return collegeSchema.parse(saved.body);
    }
    if (!response.ok) throw new Error(`college ${response.status}`);
    const college = collegeSchema.parse(await response.json());
    // Kept in the API's own shape, cut to the college's majors: the full list is 100 KB.
    await store.saveList(path, response.headers.get("etag"), { ...college, majors: { bachelors: college.majors } });
    return college;
  } catch (e) {
    if (!saved) throw e;
    return collegeSchema.parse(saved.body); // yesterday's list is still right almost every time
  }
}

async function askPlan(request: ReturnType<typeof planRequest>, { env, fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: CostDeps): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(env.url, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": env.userAgent },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return response.json();
    const error = (await response.json().catch(() => ({}))) as { error?: string; field?: string; reason?: string };
    const seconds = Number(response.headers.get("retry-after") ?? NaN);
    // The same plan would time out again, so only "busy" answers are worth one more try.
    const busy = (response.status === 429 && !error.reason) || (response.status === 503 && error.reason === "overloaded");
    if (attempt > 1 || !busy || !(seconds <= MAX_WAIT_S)) {
      throw new Error(`plan ${response.status} ${error.reason ?? ""} ${error.field ?? ""} ${error.error ?? ""}`);
    }
    await wait(seconds * 1000);
  }
}

/** The cost of one college for one student, or null when GradBuddy can't answer now. */
export async function collegeCost(query: CostQuery, deps: CostDeps): Promise<CollegeCost | null> {
  const { store, env, now = Date.now() } = deps;
  const key = answerKey(query, env.partner);
  const saved = await store.answer(key);
  const kept = saved && costSchema.safeParse(saved.body);
  if (saved && kept?.success && now - saved.at < ANSWER_MS) return kept.data;
  try {
    const college = await loadCollege(query.unitid, deps);
    const picked = matchMajor(college.majors, query.fields);
    const request = planRequest({ unitid: query.unitid, major: picked.major.name, collegeState: college.state, campusJob: query.campusJob, partner: env.partner });
    const cost = toCost(await askPlan(request, deps), college.name, picked);
    await store.saveAnswer(query.unitid, key, cost);
    return cost;
  } catch (e) {
    console.error("gradbuddy:", query.unitid, (e as Error).message);
    return kept?.success ? kept.data : null;
  }
}
