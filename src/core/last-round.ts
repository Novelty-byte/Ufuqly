// What a round that has closed would have meant: a board's real result date against a deadline that needed the final result.
import { addDays, yearOf } from "./dates";
import { PAPERWORK_DAYS } from "./result-clock";
import type { IsoDate, ResultRule } from "./types";

export type RoundVerdict = "ready" | "tight" | "late";

/** Ready: even slow papers were in time. Tight: only quick ones were. Late: not even those. */
export function lastRound(resultDate: IsoDate, deadline: IsoDate): { papersFrom: IsoDate; papersTo: IsoDate; verdict: RoundVerdict } {
  const papersFrom = addDays(resultDate, PAPERWORK_DAYS.from);
  const papersTo = addDays(resultDate, PAPERWORK_DAYS.to);
  return { papersFrom, papersTo, verdict: papersTo <= deadline ? "ready" : papersFrom <= deadline ? "tight" : "late" };
}

/** For a card whose round has closed: only where the final result was needed, in the year of the board's last result. */
export function closedRound(record: { result_rule: ResultRule; deadline: IsoDate | null }, lastResult: IsoDate | undefined, today: IsoDate): RoundVerdict | null {
  if (!lastResult || record.result_rule !== "final_required" || !record.deadline || record.deadline >= today) return null;
  return yearOf(record.deadline) === yearOf(lastResult) ? lastRound(lastResult, record.deadline).verdict : null;
}

/** The landing page's example, kept here because the live records move on to the next round. All five needed the final result. */
export const SAUDI_ROUND: { deadline: IsoDate; scholarships: readonly { name: string; url: string; women?: true }[] } = {
  deadline: "2026-10-06",
  scholarships: [
    { name: "King Saud University", url: "https://dar.ksu.edu.sa/en/overseas" },
    { name: "King Abdulaziz University", url: "https://kau.edu.sa/en/page/international-student-scholarships" },
    { name: "Umm Al-Qura University", url: "https://uqu.edu.sa/en/dar/141156" },
    { name: "Imam Mohammad Ibn Saud Islamic University", url: "https://imamu.edu.sa/Laws/en/Pages/UCDetails.aspx?rid=65&flag=true" },
    { name: "Princess Nourah bint Abdulrahman University", url: "https://pnu.edu.sa/en/RegAdm/RegBSC/pages/external.aspx", women: true },
  ],
};
