// A-level grades to a percentage, with IBCC's equivalence table (UFUQLY_BUILD_NOTES.md section 1,
// "A-level grades become a percentage").
// Source: https://ibcc.edu.pk/conversion-for-equivalence/ (checked 7 Dec 2026, as recorded in the build notes).
// Never add a value that isn't in IBCC's table: a grade not listed here means no estimate.

export const IBCC_SOURCE = { url: "https://ibcc.edu.pk/conversion-for-equivalence/", checked: "2026-12-07" } as const;

/**
 * A* and 9 are "above 90", with an exact figure IBCC publishes per subject each session; 90 is used as a
 * floor so the estimate never overstates. F and G don't count for equivalence, so they are not listed.
 */
const LETTER: Record<string, number> = { "A*": 90, A: 85, B: 75, C: 65, D: 55, E: 45 };
const NUMBER: Record<string, number> = { "9": 90, "8": 87, "7": 82, "6": 77, "5": 70, "4": 60, "3": 50, "2": 40 };

export function gradePercent(grade: string): number | null {
  const g = grade.trim().toUpperCase();
  return LETTER[g] ?? NUMBER[g] ?? null;
}

/**
 * The average of the student's A-level grades as a percentage (saved as `marks_pct` with
 * `marks_basis = grades`). Null when any grade isn't in the table: then the marks filter is skipped and
 * the card says "check after IBCC equivalence".
 */
export function aLevelPercent(grades: readonly string[]): number | null {
  if (grades.length === 0) return null;
  const values = grades.map(gradePercent);
  if (values.some((v) => v === null)) return null;
  const sum = (values as number[]).reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}
