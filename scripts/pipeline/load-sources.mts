// Loads the page list into source_pages, which no browser can read. Run it again after changing Sources.xlsx:
//   python -I scripts/pipeline/export_sources.py <Sources.xlsx> supabase/seed/private/sources.json
//   npx tsx --env-file=.env.local scripts/pipeline/load-sources.mts supabase/seed/private/sources.json
// Pages that are no longer in the file are switched off, not deleted, so their last hash is kept.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const pages = z
  .array(z.object({ url: z.url(), name: z.string(), kind: z.enum(["scholarship", "competition", "board"]), country: z.string().nullable(), official: z.boolean() }))
  .min(1)
  .parse(JSON.parse(readFileSync(process.argv[2], "utf8")));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, { auth: { persistSession: false } });

const saved = await db.from("source_pages").upsert(pages.map((p) => ({ ...p, active: true })), { onConflict: "url" }).select("id");
if (saved.error) throw new Error(`source_pages: ${saved.error.code}`);
const all = await db.from("source_pages").select("id").eq("active", true);
const keep = new Set(saved.data.map((r) => r.id));
const gone = (all.data ?? []).filter((r) => !keep.has(r.id)).map((r) => r.id);
if (gone.length) await db.from("source_pages").update({ active: false }).in("id", gone);
console.log(`${saved.data.length} pages on, ${gone.length} switched off`);
