// One stable key per scholarship or competition (UFUQLY_BUILD_NOTES.md section 1, pipeline).
// Shared by the seed script and the weekly pipeline, so both produce the same key for the same record.

const FILLER_WORDS = new Set(["scholarship", "scholarships", "programme", "programmes", "program", "programs", "award", "awards"]);

// Letters NFKD does not split into a base letter plus an accent.
const SPECIAL_LETTERS: Record<string, string> = { ı: "i", ß: "ss", ø: "o", æ: "ae", œ: "oe", đ: "d", ł: "l", þ: "th" };

// A year, or an academic year such as 2026-27 or 2026/2027.
const YEAR = /\b(?:19|20)\d{2}(?:\s*[-–/]\s*(?:\d{4}|\d{2}))?\b/g;

export function normalizeKeyPart(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[ıßøæœđłþ]/g, (ch) => SPECIAL_LETTERS[ch] ?? ch)
    .replace(YEAR, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word !== "" && !FILLER_WORDS.has(word))
    .join(" ");
}

/** Scholarships and Pakistani contests: provider + name + level. */
export function matchKey(parts: { provider: string; name: string; level?: string | null }): string {
  return [parts.provider, parts.name, parts.level ?? ""].map(normalizeKeyPart).join("|");
}

/** Devpost hackathons. */
export function devpostMatchKey(id: string | number): string {
  return `devpost:${id}`;
}

/** Hack Club's list of high school hackathons. */
export function hackClubMatchKey(id: string): string {
  return `hackclub:${id}`;
}
