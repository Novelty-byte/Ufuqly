"use server";
// Every admin action starts with the admin check (`asAdmin`), because an action can be called from outside the
// admin pages. Every write goes through `admin_write`, which saves the change and its log entry together.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isAdminEmail } from "@/core/admin/access";
import { parseBoard } from "@/core/admin/board";
import { changedFields, overlay, parseForm, stamped, TABLE, type FieldErrors, type Kind, type Values } from "@/core/admin/record";
import { karachiToday } from "@/core/dates";
import { loadItem, loadRecord } from "@/lib/admin/data";
import { adminSession, siteUrl, type AdminSession } from "@/lib/admin/server";
import { supabaseServer } from "@/lib/supabase/server";

export type AdminState = { error: "refused" | "failed" | "reviewed" | "duplicate" | "invalid" | "reason"; fields?: FieldErrors } | { sent: true } | null;

const kindOf = z.enum(["scholarship", "competition"]);
const uuid = z.uuid();
const NOTE_MAX = 500;

/** Refuses anyone who isn't an admin, then runs the action. Database refusals become a message on the form. */
async function asAdmin(what: string, work: (session: AdminSession) => Promise<AdminState>): Promise<AdminState> {
  try {
    const session = await adminSession();
    return session ? await work(session) : { error: "refused" };
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "23505") return { error: "duplicate" };
    if (code === "P0002") return { error: "reviewed" };
    console.error(`admin ${what}:`, code ?? (e as Error).message);
    return { error: "failed" };
  }
}

type Write = { action: string; table: string; id: string | null; values?: Values; queue?: string; note?: string };

async function write({ admin, db }: AdminSession, w: Write): Promise<void> {
  const { error } = await db.rpc("admin_write", { p_admin: admin, p_action: w.action, p_table: w.table, p_id: w.id, p_values: w.values ?? {}, p_queue: w.queue ?? null, p_note: w.note ?? null });
  if (error) throw error;
}

const formOf = (form: FormData): Record<string, string> => Object.fromEntries([...form].flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
const noteOf = (form: FormData): string => String(form.get("note") ?? "").trim().slice(0, NOTE_MAX);

// ---------- Signing in ----------

/** The same reply for every address, so the form doesn't tell anyone who the admins are. */
export async function sendLink(_: AdminState, form: FormData): Promise<AdminState> {
  const email = z.string().trim().max(254).pipe(z.email()).safeParse(form.get("email"));
  if (!email.success) return { error: "invalid" };
  if (isAdminEmail(email.data, process.env.ADMIN_EMAILS)) {
    const { error } = await (await supabaseServer()).auth.signInWithOtp({ email: email.data, options: { emailRedirectTo: `${siteUrl()}/admin/auth` } });
    if (error) console.error("admin sign-in email:", error.code ?? error.status);
  }
  return { sent: true };
}

export async function signOut(): Promise<void> {
  await (await supabaseServer()).auth.signOut({ scope: "local" });
  redirect("/admin/login");
}

// ---------- Review queue ----------

/** Approve, or edit and approve: the server works out which by comparing the form with what the item proposed. */
export async function approveItem(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("approve", async (session) => {
    const id = uuid.safeParse(form.get("queue"));
    const found = id.success ? await loadItem(session.db, id.data) : null;
    if (!found) return { error: "reviewed" };
    const { item, live } = found;
    // A possible duplicate is merged into the record it looks like, unless the admin says it's new.
    const target = item.change_type === "new" || (item.change_type === "possible_duplicate" && form.get("as") === "new") ? null : live;
    if (!target && item.change_type === "changed") return { error: "reviewed" };
    const parsed = parseForm(item.kind, formOf(form));
    if (!parsed.ok) return { error: "invalid", fields: parsed.errors };
    const proposed = target ? overlay(item.kind, target, item.extracted_json) : item.extracted_json;
    await write(session, {
      action: changedFields(item.kind, proposed, parsed.values).length ? "edit_approve" : "approve",
      table: TABLE[item.kind],
      id: target ? String(target.id) : null,
      values: stamped(item.kind, parsed.values, session.admin, String(target?.match_key ?? item.match_key)),
      queue: item.id,
    });
    return null;
  });
  return state ?? redirect("/admin?done=approved");
}

export async function rejectItem(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("reject", async (session) => {
    const id = uuid.safeParse(form.get("queue"));
    const reason = noteOf(form);
    if (!id.success) return { error: "reviewed" };
    if (!reason) return { error: "reason" };
    await write(session, { action: "reject", table: "review_queue", id: id.data, values: { status: "rejected", reject_reason: reason, reviewer: session.admin, reviewed_at: new Date().toISOString() } });
    return null;
  });
  return state ?? redirect("/admin?done=rejected");
}

export async function skipItem(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("skip", async (session) => {
    const id = uuid.safeParse(form.get("queue"));
    if (!id.success) return { error: "reviewed" };
    await write(session, { action: "skip", table: "review_queue", id: id.data, values: { status: "skipped", reviewer: session.admin, reviewed_at: new Date().toISOString() } });
    return null;
  });
  return state ?? redirect("/admin?done=skipped");
}

// ---------- Records ----------

export async function saveRecord(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("save", async (session) => {
    const kind = kindOf.safeParse(form.get("kind"));
    if (!kind.success) return { error: "failed" };
    const id = uuid.safeParse(form.get("id"));
    const live = id.success ? await loadRecord(session.db, kind.data, id.data) : null;
    if (form.get("id") && !live) return { error: "failed" };
    const parsed = parseForm(kind.data, formOf(form));
    if (!parsed.ok) return { error: "invalid", fields: parsed.errors };
    await write(session, {
      action: live ? "edit" : "add",
      table: TABLE[kind.data],
      id: live ? String(live.id) : null,
      values: stamped(kind.data, parsed.values, session.admin, live ? String(live.match_key) : null),
    });
    return null;
  });
  return state ?? redirect("/admin/records?done=saved");
}

const marked = async (session: AdminSession, form: FormData, write_: (kind: Kind, id: string) => Write | null): Promise<AdminState> => {
  const [kind, id] = [kindOf.safeParse(form.get("kind")), uuid.safeParse(form.get("id"))];
  const w = kind.success && id.success ? write_(kind.data, id.data) : null;
  if (!w) return { error: "failed" };
  await write(session, w);
  return null;
};

export async function markRecheck(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("recheck", (session) => marked(session, form, (kind, id) => ({ action: "recheck", table: TABLE[kind], id, values: { needs_recheck: true } })));
  return state ?? redirect("/admin/records?done=recheck");
}

// ---------- Spot-check ----------

export async function spotCheck(_: AdminState, form: FormData): Promise<AdminState> {
  const state = await asAdmin("spot-check", async (session) => {
    const matches = form.get("result") === "match";
    const note = noteOf(form);
    if (!matches && !note) return { error: "reason" };
    return marked(session, form, (kind, id) =>
      matches
        ? { action: "spot_match", table: TABLE[kind], id, values: { last_checked: karachiToday(), checked_by: session.admin, needs_recheck: false } }
        : { action: "spot_mismatch", table: TABLE[kind], id, values: { needs_recheck: true }, note },
    );
  });
  if (!state) refresh();
  return state;
}

// ---------- Board dates ----------

export async function saveBoard(_: AdminState, form: FormData): Promise<AdminState> {
  let board = "";
  const state = await asAdmin("board", async (session) => {
    board = String(form.get("board") ?? "");
    const { data: same, error } = await session.db.from("board_result_history").select("id, region").eq("board", board);
    if (error) throw error;
    const id = String(form.get("id") ?? "");
    if (!same.length || (id && !same.some((r) => String(r.id) === id))) return { error: "failed" };
    const parsed = parseBoard(formOf(form));
    if (!parsed.ok) return { error: "invalid", fields: parsed.errors };
    await write(session, { action: id ? "edit" : "add", table: "board_result_history", id: id || null, values: { ...parsed.values, board, region: same[0].region } });
    return null;
  });
  return state ?? redirect(`/admin/boards?board=${encodeURIComponent(board)}&done=saved`);
}

/** Approves or rejects a date the weekly search found. Approving writes it to every board of the find. */
export async function reviewFind(_: AdminState, form: FormData): Promise<AdminState> {
  const approve = form.get("approve") === "yes";
  const state = await asAdmin("board find", async (session) => {
    const id = uuid.safeParse(form.get("id"));
    if (!id.success) return { error: "reviewed" };
    const { error } = await session.db.rpc("review_board_date", { p_admin: session.admin, p_id: id.data, p_approve: approve });
    if (error) throw error;
    return null;
  });
  return state ?? redirect(`/admin/boards?done=${approve ? "approved" : "rejected"}`);
}
