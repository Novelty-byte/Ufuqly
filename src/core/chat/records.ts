// Records a side question can use (UFUQLY_BUILD_NOTES.md section 5, step 4): up to 3 verified scholarships
// or competitions whose name matches the question, looked up on the server. Gemini may name only these,
// and code keeps only the record ids it passed in.
import { normalizeKeyPart } from "../match-key";
import type { Coverage, IsoDate, ScholarshipLevel } from "../types";

export const MAX_RECORDS = 3;

export type ScholarshipRecord = {
  kind: "scholarship";
  id: string;
  name: string;
  provider: string;
  country: string;
  level: ScholarshipLevel;
  coverage: Coverage;
  deadline: IsoDate | null;
  deadlineVaries: boolean;
  resultRule: string;
  minPct: number | null;
  ageMax: number | null;
  groupsAllowed: string | null;
  fieldsOfStudy: string | null;
  testsNeeded: string | null;
  officialUrl: string;
  freeToApply: boolean | null;
  lastChecked: IsoDate;
};

export type CompetitionRecord = {
  kind: "competition";
  id: string;
  name: string;
  tier: string;
  subject: string | null;
  runBy: string | null;
  country: string;
  mode: string;
  classes: string | null;
  maxAge: number | null;
  openDate: IsoDate | null;
  deadline: IsoDate;
  contestDates: string | null;
  entryFee: string | null;
  leadsTo: string | null;
  officialUrl: string;
  lastChecked: IsoDate;
};

export type ChatRecord = ScholarshipRecord | CompetitionRecord;

// "Turkey" in a question should find "Türkiye" in a record's name.
const QUERY_ALIASES: Readonly<Record<string, string>> = { turkey: "turkiye" };

// Words that never name a programme ("the" would match "The University of ...").
const STOPWORDS = new Set(
  ("the and for are any can how what when where which who why about does did with from this that there have has get its you your me my tell know give need want apply last date much many also other more info information please will would should could okay thanks plz pls kya hai " +
    "hain mujhe mujhay batao batayein batain baare bare mein kab kaise aur liye lye wala wali koi kaun kon konsa konsi kaunsi kitna kitni kar karna karni tak kis nahi aap apni apna chahiye sakta sakti hoti hota").split(
    " ",
  ),
);

/** A question's words, normalized like `match_key`, for the name lookup. */
export function lookupQuery(message: string): string {
  const words = normalizeKeyPart(message).split(" ").filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const aliases = words.flatMap((w) => (QUERY_ALIASES[w] ? [QUERY_ALIASES[w]] : []));
  return [...new Set([...words, ...aliases])].join(" ").slice(0, 300);
}

/** Code keeps only ids it passed in, at most 3 (the `record_ids` filter). */
export function keepRecordIds(ids: readonly string[], passed: readonly ChatRecord[]): string[] {
  const known = new Set(passed.map((r) => r.id));
  return [...new Set(ids)].filter((id) => known.has(id)).slice(0, MAX_RECORDS);
}
