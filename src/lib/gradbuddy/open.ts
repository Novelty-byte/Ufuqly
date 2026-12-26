import "server-only";
// The US colleges in our records, open to everyone. Only these are ever asked about, so nobody can use our pages to
// call GradBuddy for anything else. Their answers are the same for every visitor, so all visitors share one copy.
import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import { yearCost, type CollegeCost } from "@/core/gradbuddy";
import { allowedLevels } from "@/core/matcher";
import { countryMatches } from "@/core/requirements";
import { serverEnv } from "@/lib/env";
import { planCandidates, planRecords } from "@/lib/plan/data";
import { openCost } from "./store";

const reader = () => createClient(serverEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

/** College ids by the name of their record. */
export async function usColleges(): Promise<{ unitid: string; name: string }[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 6 * 3600 });
  const at = { db: reader(), serverKey: serverEnv().SERVER_RECORDS_KEY };
  const all = await planCandidates(at, allowedLevels("class_12"));
  const records = await planRecords(at, all.filter((r) => countryMatches(r.country, ["USA"])).map((r) => r.id));
  return records.flatMap((r) => (r.college_unitid ? [{ unitid: r.college_unitid, name: r.name }] : []));
}

export type OpenCollege = { unitid: string; name: string; cost: CollegeCost | null };

/** Every college with its cost, the lowest first. One that GradBuddy can't answer for now comes last, and is asked for again soon. */
export async function openColleges(): Promise<OpenCollege[]> {
  "use cache";
  const waiting = [...(await usColleges())];
  const db = reader();
  const found: OpenCollege[] = [];
  const until = AbortSignal.timeout(25_000); // for the whole list, so a slow GradBuddy never holds up a build
  // two at a time: GradBuddy is a small service
  const ask = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) found.push({ ...next, cost: await openCost(db, { unitid: next.unitid, campusJob: false }, until) });
  };
  await Promise.all([ask(), ask()]);
  const day = 24 * 3600;
  if (found.every((c) => c.cost)) cacheLife({ stale: 300, revalidate: day, expire: 7 * day });
  else cacheLife({ stale: 300, revalidate: 600, expire: day });
  const price = (c: OpenCollege) => (c.cost ? yearCost(c.cost) : Infinity);
  return found.sort((a, b) => (price(a) === price(b) ? a.name.localeCompare(b.name) : price(a) - price(b)));
}
