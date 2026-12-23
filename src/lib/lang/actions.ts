"use server";
// The student's language on their profile, which the reminder emails are written in. It's written with their
// own session (RLS). A visitor without a profile has only the cookie; ingest-profile saves it later.
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { isLang, type Lang } from "@/messages/lang";

export async function saveLanguage(lang: Lang): Promise<void> {
  if (!isLang(lang)) return;
  try {
    const db = await supabaseServer();
    const student = await currentUserId(db);
    if (!student) return;
    const { error } = await db.from("profiles").update({ lang }).eq("id", student);
    if (error) throw new Error(`profiles: ${error.code}`);
  } catch (e) {
    console.error("save language:", (e as Error).message);
  }
}
