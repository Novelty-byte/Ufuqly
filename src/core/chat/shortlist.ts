// Which of the student's own shortlist a side question is about (UFUQLY_BUILD_NOTES.md section 5, step 4):
// the records it names; or those in a country, or covering something, that it mentions; or, for a question
// about the plan itself, the next deadlines. Anything else gets no records, and the reply says so.
import { normalizeKeyPart } from "../match-key";
import { countryMatches } from "../requirements";
import { COVERAGE_ITEMS, type CoverageItem, type IsoDate } from "../types";
import { MAX_RECORDS, type ScholarshipRecord } from "./records";

const COVERAGE_WORDS: Record<CoverageItem, RegExp> = {
  tuition: /\b(tuition|fees?)\b/i,
  stipend: /\b(stipend|living|monthly|allowance|mahana)\b/i,
  housing: /\b(housing|accommodation|hostel|dorm|rent|rehaish|rehne)\b/i,
  flights: /\b(flights?|airfare|tickets?|travel)\b/i,
  insurance: /\b(insurance|medical cover)\b/i,
  app_fee: /\bapplication fee\b/i,
};
const ABOUT_PLAN = /\b(deadlines?|scholarships?|plan|shortlist|first|next|soon(est)?|close|closing|apply|free|pehl[aei]|agl[aei]|jald[i]?|muft|aakhri)\b/i;
/** Two-letter country names are read in capitals only, so "us" and "uk" inside a sentence never count by chance. */
const SHORT_COUNTRY = /\b(US|USA|UK|UAE|EU)\b/g;

const words = (text: string) => normalizeKeyPart(text).split(" ").filter((w) => w.length >= 3);

export function pickFromShortlist(query: string, message: string, shortlist: readonly ScholarshipRecord[], today: IsoDate): ScholarshipRecord[] {
  const asked = new Set(query.split(" "));
  // A word most of the shortlist shares ("university") names nothing.
  const count = new Map<string, number>();
  for (const r of shortlist) for (const w of new Set(words(r.name))) count.set(w, (count.get(w) ?? 0) + 1);
  const hits = (r: ScholarshipRecord) => words(r.name).filter((w) => asked.has(w) && (count.get(w) ?? 0) <= 3).length;
  const soonest = [...shortlist].sort((a, b) => dueRank(a, today).localeCompare(dueRank(b, today)));

  const named = soonest.filter((r) => hits(r) > 0).sort((a, b) => hits(b) - hits(a));
  if (named.length) return named.filter((r) => hits(r) === hits(named[0])).slice(0, MAX_RECORDS);

  const shortNames = message.match(SHORT_COUNTRY) ?? [];
  const inCountry = (r: ScholarshipRecord) => countryMatches(r.country, shortNames) || words(r.country).some((w) => w !== "multiple" && asked.has(w));
  const items = COVERAGE_ITEMS.filter((item) => COVERAGE_WORDS[item].test(message));
  const covers = (r: ScholarshipRecord) => items.every((item) => r.coverage[item] === "yes" || r.coverage[item] === "partly");
  // Full cover goes before partial cover, or three partial ones with early deadlines would hide it.
  const coverRank = (r: ScholarshipRecord) => dueRank(r, today)[0] + (items.every((item) => r.coverage[item] === "yes") ? "0" : "1");
  const located = soonest.filter(inCountry);
  if (located.length || items.length) {
    return (located.length ? located : soonest).filter(covers).sort((a, b) => coverRank(a).localeCompare(coverRank(b))).slice(0, MAX_RECORDS);
  }
  return ABOUT_PLAN.test(message) ? soonest.slice(0, MAX_RECORDS) : [];
}

/** Open deadlines first, soonest first; then records with no single date; then passed ones. */
function dueRank(r: ScholarshipRecord, today: IsoDate): string {
  if (r.deadline === null) return "1";
  return r.deadline >= today ? `0${r.deadline}` : `2${r.deadline}`;
}
