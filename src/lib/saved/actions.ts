"use server";
// Save and remove, with the student's own session. The database decides what may be saved.
import { refresh } from "next/cache";
import { z } from "zod";
import type { SavedKind } from "@/core/saved";
import { currentUserId, keepSession, supabaseServer } from "@/lib/supabase/server";

const item = z.object({ kind: z.enum(["scholarship", "competition"]), id: z.uuid(), on: z.boolean() });

/** `no_session`: this browser has no hidden account yet, so it makes one and asks again. */
export async function setSaved(kind: SavedKind, id: string, on: boolean): Promise<"done" | "failed" | "no_session"> {
  const parsed = item.safeParse({ kind, id, on });
  if (!parsed.success) return "failed";
  try {
    const db = await supabaseServer();
    if (!(await currentUserId(db))) return "no_session";
    const { data, error } = await db.rpc("set_saved", { p_type: kind, p_id: id, p_on: on });
    if (error) throw new Error(`set_saved: ${error.code}`);
    if (data !== true) return "failed";
    await keepSession();
  } catch (e) {
    console.error("save item:", (e as Error).message);
    return "failed";
  }
  refresh(); // so the other pages, and Back, show it
  return "done";
}
