"use server";
// One tick in a scholarship's to-do list, saved with the student's own session (RLS).
import { refresh } from "next/cache";
import { z } from "zod";
import { TODO_KEY, withTick, type TodoDone } from "@/core/todo";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";

const tick = z.object({ key: z.string().regex(TODO_KEY), done: z.boolean() });

/** False when it couldn't be saved. A browser sends its actions one after the other, so quick ticks don't overwrite each other. */
export async function saveTodo(key: string, done: boolean): Promise<boolean> {
  const parsed = tick.safeParse({ key, done });
  if (!parsed.success) return false;
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return false;
    const plan = await db.from("plans").select("todo_done").eq("profile_id", student).maybeSingle();
    if (plan.error) throw new Error(`plans: ${plan.error.code}`);
    if (!plan.data) return false;
    const { error } = await db.from("plans").update({ todo_done: withTick(plan.data.todo_done as TodoDone, key, done) }).eq("profile_id", student);
    if (error) throw new Error(`plans: ${error.code}`);
  } catch (e) {
    console.error("save to-do:", (e as Error).message);
    return false;
  }
  refresh(); // so Back shows the plan with the new count
  return true;
}
