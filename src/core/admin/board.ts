// One row of board_result_history as an admin edits it.
import { STUDENT_GROUPS } from "../types";
import { readFields, type Field, type FieldErrors, type Values } from "./record";

export const BOARD_FIELDS: readonly Field[] = [
  { name: "exam", type: "choice", options: ["hssc_part1", "hssc_part2", "al_may_june", "al_oct_nov", "al_january"], required: true },
  { name: "year", type: "number", range: [2000, 2100], required: true },
  { name: "student_group", type: "choice", options: ["all", ...STUDENT_GROUPS], required: true },
  { name: "status", type: "choice", options: ["date_announced", "result_out", "not_announced", "couldnt_find"], required: true },
  { name: "result_date", type: "date" },
  { name: "result_source_url", type: "url" },
  { name: "exam_end", type: "date" },
  { name: "exam_end_source_url", type: "url" },
  { name: "notes", type: "long" },
];

export function parseBoard(form: Record<string, string>): { ok: true; values: Values } | { ok: false; errors: FieldErrors } {
  const { clean, errors } = readFields(BOARD_FIELDS, form);
  // The Result Clock shows these two as the board's official date, with high confidence.
  const official = clean.status === "result_out" || clean.status === "date_announced";
  if (official && !clean.result_date) errors.result_date ??= "required";
  if (official && !clean.result_source_url) errors.result_source_url ??= "required";
  if (clean.result_date && clean.exam_end && clean.result_date <= clean.exam_end) errors.result_date ??= "result_before_exam";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values: clean };
}
