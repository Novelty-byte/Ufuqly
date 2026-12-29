// How often one internet connection may use what costs money and needs no login: Gemini reads the chat's typed messages
// (a tapped option costs nothing), and Gemini and Tavily do the scam check. Many students can share one mobile
// connection, so the limits are far above what one of them needs. `mail` is the email that checks an address for reminders.
import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const HOURLY = { chat: 150, check: 20, mail: 10 } as const;

/** An IPv4 address, or the first half of an IPv6 one: a home or a phone gets all the addresses that start with it. */
export function connectionOf(ip: string): string {
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [start, end] = ip.toLowerCase().split("::").map((half) => half.split(":").filter(Boolean));
  const groups = end ? [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** Counts this request, and says whether it is one too many this hour. A count that fails stops nobody. */
export async function overLimit(request: { headers: Pick<Headers, "get"> }, what: keyof typeof HOURLY, { db, serverKey }: { db: SupabaseClient; serverKey: string }): Promise<boolean> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim(); // Vercel writes it itself, so nobody can make one up
  if (!ip) return false;
  const p_who = createHmac("sha256", serverKey).update(connectionOf(ip)).digest("base64url");
  const { data, error } = await db.rpc("count_request", { p_key: serverKey, p_what: what, p_who });
  if (error) console.error("count request:", error.code);
  return !error && Number(data) > HOURLY[what];
}

export const tooMany = () => Response.json({ error: "too_many" }, { status: 429, headers: { "Cache-Control": "no-store" } });
