// A scholarship or competition as an admin edits it: the form's fields, their checks, the warnings beside them and
// how a pipeline item is laid over its live record. Values here are the tables' own columns.
import { hostOf, isOfficial } from "../check/links";
import { karachiToday } from "../dates";
import { matchKey } from "../match-key";
import { COVERAGE_ITEMS, type IsoDate } from "../types";

export type Kind = "scholarship" | "competition";
export const TABLE = { scholarship: "scholarships", competition: "competitions" } as const;
export type Values = Record<string, unknown>;

export type Field = {
  name: string;
  type: "text" | "long" | "url" | "date" | "number" | "choice";
  required?: boolean;
  options?: readonly string[];
  /** Numbers: the smallest and largest allowed; whole numbers only unless `decimal`. */
  range?: readonly [number, number];
  decimal?: boolean;
};

export const COVER_FIELDS = COVERAGE_ITEMS.map((item) => `coverage.${item}`);
export const RULES = ["part1_ok", "provisional_ok", "final_required", "upload_by"] as const;
const COVER = ["not_stated", "yes", "partly", "no"] as const;

export const FIELDS: Record<Kind, readonly Field[]> = {
  scholarship: [
    { name: "name", type: "text", required: true },
    { name: "provider", type: "text", required: true },
    { name: "country", type: "text", required: true },
    { name: "level", type: "choice", options: ["bachelors", "masters", "both"], required: true },
    { name: "deadline", type: "date" },
    { name: "deadline_varies", type: "choice", options: ["no", "yes"], required: true },
    { name: "result_rule", type: "choice", options: RULES, required: true },
    { name: "upload_by", type: "date" },
    ...COVER_FIELDS.map((name): Field => ({ name, type: "choice", options: COVER, required: true })),
    { name: "min_pct", type: "number", range: [0, 100], decimal: true },
    { name: "age_max", type: "number", range: [1, 100] },
    { name: "groups_allowed", type: "text" },
    { name: "fields_of_study", type: "text" },
    { name: "tests_needed", type: "text" },
    { name: "free_to_apply", type: "choice", options: ["not_stated", "yes", "no"], required: true },
    { name: "official_url", type: "url", required: true },
    { name: "apply_url", type: "url" },
    { name: "deadline_source_url", type: "url" },
    { name: "college_unitid", type: "text" },
    { name: "notes", type: "long" },
  ],
  competition: [
    { name: "name", type: "text", required: true },
    { name: "run_by", type: "text" },
    { name: "tier", type: "choice", options: ["S", "A", "B", "C"], required: true },
    { name: "country", type: "text", required: true },
    { name: "mode", type: "choice", options: ["online", "in_person", "both"], required: true },
    { name: "subject", type: "text" },
    { name: "deadline", type: "date", required: true },
    { name: "open_date", type: "date" },
    { name: "contest_dates", type: "text" },
    { name: "classes", type: "text" },
    { name: "max_age", type: "number", range: [1, 100] },
    { name: "entry_fee", type: "text" },
    { name: "leads_to", type: "text" },
    { name: "official_url", type: "url", required: true },
    { name: "date_source_url", type: "url" },
    { name: "notes", type: "long" },
  ],
};

// ---------- Columns to form and back ----------

const show = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

/** A record's columns as the form's text values. */
export function toForm(kind: Kind, values: Values): Record<string, string> {
  const form: Record<string, string> = {};
  const coverage = (values.coverage ?? {}) as Record<string, unknown>;
  const eligibility = (values.eligibility ?? {}) as Record<string, unknown>;
  const rule = show(values.result_rule);
  for (const { name, options } of FIELDS[kind]) {
    if (name.startsWith("coverage.")) form[name] = show(coverage[name.slice(9)]) || "not_stated";
    else if (name === "classes" || name === "max_age") form[name] = show(eligibility[name]);
    else if (name === "deadline_varies") form[name] = values.deadline_varies === true ? "yes" : "no";
    else if (name === "free_to_apply") form[name] = values.free_to_apply === true ? "yes" : values.free_to_apply === false ? "no" : "not_stated";
    else if (name === "result_rule") form[name] = rule.startsWith("upload_by:") ? "upload_by" : rule;
    else if (name === "upload_by") form[name] = rule.startsWith("upload_by:") ? rule.slice(10) : "";
    else form[name] = show(values[name]);
    if (options && form[name] && !options.includes(form[name])) form[name] = "";
  }
  return form;
}

export const realDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
export const webUrl = (v: string): boolean => /^https?:\/\//i.test(v) && URL.canParse(v);

export type FieldError = "required" | "date" | "url" | "number" | "choice" | "too_long" | "deadline_or_varies" | "both_deadlines" | "result_before_exam";
export type FieldErrors = Record<string, FieldError>;
export type Parsed = { ok: true; values: Values } | { ok: false; errors: FieldErrors };

/** Each field on its own: trimmed, and checked against its type. */
export function readFields(fields: readonly Field[], form: Record<string, string>) {
  const errors: FieldErrors = {};
  const clean: Record<string, string | number | null> = {};
  for (const { name, type, required, options, range = [0, Infinity], decimal } of fields) {
    const v = (form[name] ?? "").replace(/\r\n/g, "\n").trim(); // forms send line breaks as CRLF
    if (!v) {
      if (required) errors[name] = "required";
      clean[name] = null;
    } else if (v.length > 4000) errors[name] = "too_long";
    else if (type === "date" && !realDate(v)) errors[name] = "date";
    else if (type === "url" && !webUrl(v)) errors[name] = "url";
    else if (type === "choice" && !options?.includes(v)) errors[name] = "choice";
    else if (type === "number") {
      const n = Number(v);
      if (!(n >= range[0] && n <= range[1]) || (!decimal && !Number.isInteger(n))) errors[name] = "number";
      clean[name] = n;
    } else clean[name] = v;
  }
  return { clean, errors };
}

/** The form's text values, checked, as the table's columns. */
export function parseForm(kind: Kind, form: Record<string, string>): Parsed {
  const { clean, errors } = readFields(FIELDS[kind], form);
  const values: Values = {};
  for (const [name, v] of Object.entries(clean)) {
    if (!name.startsWith("coverage.") && !["upload_by", "classes", "max_age", "deadline_varies", "free_to_apply"].includes(name)) values[name] = v;
  }
  if (kind === "scholarship") {
    const varies = clean.deadline_varies === "yes";
    if (varies && clean.deadline) errors.deadline = "both_deadlines";
    if (!varies && !clean.deadline) errors.deadline ??= "deadline_or_varies";
    if (clean.result_rule === "upload_by" && !clean.upload_by) errors.upload_by ??= "required";
    values.deadline_varies = varies;
    values.free_to_apply = clean.free_to_apply === "yes" ? true : clean.free_to_apply === "no" ? false : null;
    values.coverage = Object.fromEntries(COVERAGE_ITEMS.map((item) => [item, clean[`coverage.${item}`]]));
    if (clean.result_rule === "upload_by") values.result_rule = `upload_by:${clean.upload_by}`;
  } else {
    values.eligibility = { classes: clean.classes, max_age: clean.max_age };
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values };
}

// ---------- Saving ----------

/** The id of a hackathon from Devpost or Hack Club stays its key whatever the name becomes. */
const FEED_KEY = /^(?:devpost|hackclub):/;

export function keyFor(kind: Kind, values: Values, current?: string | null): string {
  if (current && FEED_KEY.test(current)) return current;
  return kind === "scholarship"
    ? matchKey({ provider: show(values.provider), name: show(values.name), level: show(values.level) })
    : matchKey({ provider: show(values.run_by), name: show(values.name) });
}

/** What every admin save adds: it was checked today, by whom, and it needs another look only when its deadline has passed. */
export function stamped(kind: Kind, values: Values, admin: string, currentKey?: string | null, today: IsoDate = karachiToday()): Values {
  const deadline = values.deadline as IsoDate | null;
  return { ...values, match_key: keyFor(kind, values, currentKey), verified: true, last_checked: today, checked_by: admin, needs_recheck: deadline !== null && deadline < today };
}

// ---------- A pipeline item beside its live record ----------

const empty = (v: unknown) => v === null || v === undefined || v === "" || v === "not_stated";

/** The live record with what the page now says. A blank never wipes a value, and last year's date never replaces a later one. */
export function overlay(kind: Kind, live: Values, found: Values, today: IsoDate = karachiToday()): Values {
  const out: Values = { ...live };
  for (const [name, v] of Object.entries(found)) {
    if (name === "coverage" || name === "eligibility") {
      const kept = Object.entries((v ?? {}) as Values).filter(([, x]) => !empty(x));
      out[name] = { ...((live[name] ?? {}) as Values), ...Object.fromEntries(kept) };
    } else if (name === "deadline" && typeof v === "string") {
      if (v >= today || typeof live.deadline !== "string" || v > live.deadline) out.deadline = v;
    } else if (!empty(v) && name !== "deadline_varies") out[name] = v;
  }
  if (kind === "scholarship") out.deadline_varies = out.deadline ? false : live.deadline_varies === true || found.deadline_varies === true;
  return out;
}

/** The form fields whose values differ. */
export function changedFields(kind: Kind, a: Values, b: Values): string[] {
  const [x, y] = [toForm(kind, a), toForm(kind, b)];
  return FIELDS[kind].map((f) => f.name).filter((name) => x[name] !== y[name]);
}

export type Warning = "date_past" | "no_deadline" | "no_rule" | "not_official" | "empty_required" | "not_official_source";

/** What an admin should look at before approving. */
export function warningsFor(kind: Kind, values: Values, sourceUrl: string | null, known: ReadonlySet<string>, today: IsoDate = karachiToday()): Warning[] {
  const form = toForm(kind, values);
  const out: Warning[] = [];
  if (form.deadline && form.deadline < today) out.push("date_past");
  if (!form.deadline && form.deadline_varies !== "yes") out.push("no_deadline");
  if (kind === "scholarship" && !form.result_rule) out.push("no_rule");
  if (form.official_url && !isOfficial(hostOf(form.official_url), known)) out.push("not_official");
  if (sourceUrl && !isOfficial(hostOf(sourceUrl), known)) out.push("not_official_source");
  if (FIELDS[kind].some((f) => f.required && !form[f.name] && f.name !== "result_rule" && f.name !== "deadline")) out.push("empty_required");
  return out;
}
