// Step 2, check 1: does the post name a programme in our verified records?
import { normalizeKeyPart } from "../match-key";

export type CheckRecord = { id: string; kind: "scholarship" | "competition"; name: string; provider: string; url: string; lastChecked: string; country?: string; /** A contest's entry fee, as our record words it. */ fee?: string | null };

export const MAX_MATCHES = 3;

/** Lower case without accents or years, like match_key, but "scholarship" stays: "Türkiye Scholarships" needs it. */
const FILLER = /\b(scholarship|program|award)(?:s|mes?|mme|mmes)?\b/g;
function phrase(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .replace(/\bturkey\b/g, "turkiye")
    .replace(/\b(?:19|20)\d{2}(?:\s*[-–/]\s*(?:\d{4}|\d{2}))?\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(FILLER, "$1")
    .trim();
}

// Words that don't tell one programme from another, countries among them.
const GENERIC = new Set(
  (
    "the of for and in at via a an to university universities college school institute international global world national government state students student graduate undergraduate " +
    "postgraduate masters master bachelors phd doctoral research degree fellowship fellowships leadership leaders fund funded full external financial aid need based merit admission entrance excellence " +
    "opportunity talent challenge competition contest olympiad prize essay math mathematics science sciences physics chemistry biology young youth junior high summer online stem foundation society programme " +
    "pakistan pakistani usa uk china chinese japan japanese korea korean turkiye hungary romania romanian italy germany german france saudi arabia arab shanghai europe european non citizens countries developing " +
    "joint type track selection right study partnership bilateral award great earth blue planet diamond breakthrough conference model united nations test team"
  ).split(" "),
);

/**
 * Short forms in the name, matched in capitals only: "MEXT", "GKS", "NSTC". A contest's first word counts only when
 * the name spells it out: in "LUMS Model United Nations" it is the host, which runs much more than this contest.
 */
function shortForms({ name, kind }: CheckRecord): string[] {
  const inBrackets = [...name.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1].match(/\b[A-Z][A-Z0-9]{2,}\b/g) ?? []);
  const first = (kind === "competition" ? /^[A-Z][A-Z0-9]{2,}(?=\s*\()/ : /^[A-Z][A-Z0-9]{2,}\b/).exec(name)?.[0];
  return [...inBrackets, ...(first ? [first] : [])].filter((w) => !["PHD", "STEM", "MFA", "USA", "TED", "GREAT"].includes(w));
}

/** How surely the post names this record: a full name beats a short form, which beats part of the name. 0 is no match. */
function score(post: string, postPhrase: string, record: CheckRecord): number {
  const brackets = [...record.name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const main = record.name.replace(/\([^)]*\)/g, " ").split(/\s[–-]\s|:\s/)[0];
  const has = (text: string) => phrase(text).includes(" ") && ` ${postPhrase} `.includes(` ${phrase(text)} `);
  if ([main, ...brackets.filter((b) => b.trim().includes(" "))].some(has)) return 3;
  if (shortForms(record).some((w) => new RegExp(String.raw`(?<![A-Za-z0-9])${w}(?![A-Za-z0-9])`).test(post))) return 2;
  const own = [...new Set(normalizeKeyPart(main).split(" "))].filter((w) => w.length >= 4 && !GENERIC.has(w));
  const words = new Set(postPhrase.split(" "));
  const found = own.filter((w) => words.has(w)).length;
  // One word of a contest's name ("Copernicus") is too little; a scholarship's own word ("Chevening") isn't.
  const enough = record.kind === "scholarship" ? 1 : 2;
  return found >= enough && found / own.length > 0.5 ? found / own.length : 0;
}

/** The records the post names, the surest first. */
export function matchRecords(post: string, records: readonly CheckRecord[]): CheckRecord[] {
  const postPhrase = phrase(post);
  const scored = records.map((record) => ({ record, score: score(post, postPhrase, record) })).filter((r) => r.score > 0);
  const best = Math.max(0, ...scored.map((r) => r.score));
  return scored.filter((r) => r.score === best).map((r) => r.record).slice(0, MAX_MATCHES);
}
