// Domain types shared by the core logic. They mirror the database's allowed values
// (supabase/migrations/20261221192956_schema.sql) but carry no database code.

/** A calendar date, `YYYY-MM-DD`. Compared as text, which sorts the same as the dates. */
export type IsoDate = string;

export const STUDENT_GROUPS = ["pre_medical", "pre_engineering", "ics", "commerce", "humanities", "general_science"] as const;
export type StudentGroup = (typeof STUDENT_GROUPS)[number];

/** class_11 / class_12 / finished also cover A-levels (AS year / A2 year / finished A-levels). */
export type Stage = "class_11" | "class_12" | "finished" | "bachelors";

export type MarksBasis = "matric" | "part1" | "final" | "grades" | "cgpa";

export type ExamCode = "hssc_part1" | "hssc_part2" | "al_may_june" | "al_oct_nov" | "al_january";

export type ResultStatus = "result_out" | "date_announced" | "not_announced" | "couldnt_find";

export type Confidence = "high" | "medium" | "low";

/** One row of `board_result_history`. */
export type BoardResultRow = {
  board: string;
  exam: ExamCode;
  year: number;
  student_group: StudentGroup | "all";
  status: ResultStatus;
  exam_end: IsoDate | null;
  result_date: IsoDate | null;
};

export type ScholarshipLevel = "bachelors" | "masters" | "both";

export type CoverageValue = "yes" | "partly" | "no" | "not_stated";
export const COVERAGE_ITEMS = ["tuition", "stipend", "housing", "flights", "insurance", "app_fee"] as const;
export type CoverageItem = (typeof COVERAGE_ITEMS)[number];
export type Coverage = Partial<Record<CoverageItem, CoverageValue>>;

/** `part1_ok` | `provisional_ok` | `final_required` | `upload_by:YYYY-MM-DD` */
export type ResultRule = string;
