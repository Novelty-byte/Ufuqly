// Reads the free-text requirement columns of `scholarships` (groups allowed, fields of study, tests
// needed, country). The text comes from people filling in Scholarships.xlsx, so the rules are lenient:
// when the text can't be read, nothing is excluded and the card shows the text as written.
import type { StudentGroup } from "./types";

export function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const hasPhrase = (haystack: string, phrase: string) => ` ${haystack} `.includes(` ${phrase} `);
const withoutParentheses = (text: string) => text.replace(/\([^)]*\)/g, " ");

// ---------- Groups allowed ----------

const SCIENCE_GROUPS: StudentGroup[] = ["pre_engineering", "pre_medical", "ics", "general_science"];

export type GroupRule = { open: true } | { open: false; allowed: ReadonlySet<StudentGroup>; aLevelOnly: boolean };

/** "Any …" is open (the bracket is a note for the card); otherwise the groups named before any bracket. */
export function parseGroupRule(text: string | null): GroupRule {
  if (!text || /^\s*any\b/i.test(text)) return { open: true };
  const t = norm(withoutParentheses(text));
  const aLevelOnly = /^a level students\b/.test(t);
  const allowed = new Set<StudentGroup>();
  if (/\bpre engineering\b/.test(t)) allowed.add("pre_engineering");
  if (/\bpre medical\b/.test(t)) allowed.add("pre_medical");
  if (/\bics\b/.test(t)) allowed.add("ics");
  if (/\b(commerce|i com)\b/.test(t)) allowed.add("commerce");
  if (/\b(humanities|arts|fa)\b/.test(t)) allowed.add("humanities");
  if (/\bgeneral science\b/.test(t)) allowed.add("general_science");
  if (/\bscience\b/.test(t.replace(/\bgeneral science\b/g, ""))) SCIENCE_GROUPS.forEach((g) => allowed.add(g));
  if (!aLevelOnly && allowed.size === 0) return { open: true }; // can't tell: don't exclude
  return { open: false, allowed, aLevelOnly };
}

/** False only when the text clearly rules the student out. A-level students have no FSc group. */
export function groupAllows(rule: GroupRule, student: { group: StudentGroup | null; aLevel: boolean }): boolean {
  if (rule.open) return true;
  if (rule.aLevelOnly) return student.aLevel;
  if (student.aLevel || student.group === null) return true;
  return rule.allowed.has(student.group);
}

// ---------- Fields of study ----------

/** The field choices the chat offers; each matches records by these patterns. */
export const FIELDS = {
  engineering: [/\bengineering\b/i],
  computer_science: [/\bcomput(er|ing)\b/i, /\bsoftware\b/i, /\bdata science\b/i, /\bartificial intelligence\b/i, /\bmachine learning\b/i, /\brobotics\b/i, /\bAI\b/, /\bIT\b/],
  medicine: [/\bmedic(ine|al)\b/i, /\bhealth\b/i, /\bdental\b/i, /\bpharmacy\b/i, /\bnursing\b/i],
  natural_sciences: [/(?<!(computer|data|social|political) )\bsciences?\b/i, /\bphysics\b/i, /\bchemistry\b/i, /\bbiology\b/i, /\bmath(s|ematics)\b/i],
  business: [/\bbusiness\b/i, /\bmanagement\b/i, /\bfinance\b/i, /\baccounting\b/i, /\bcommerce\b/i],
  economics: [/\beconomics\b/i],
  law: [/\blaw\b/i],
  social_sciences: [/\bsocial sciences?\b/i, /\bpolitic(s|al)\b/i, /\binternational relations\b/i, /\bdevelopment\b/i, /\bjournalism\b/i, /\bpeace\b/i, /\bpublic policy\b/i],
  humanities_arts: [/\bhumanities\b/i, /\barts?\b/i, /\bislamic\b/i, /\barabic\b/i, /\bliterature\b/i, /\bhistory\b/i, /\blanguages?\b/i],
  architecture_design: [/\barchitecture\b/i, /\bdesign\b/i],
} as const satisfies Record<string, readonly RegExp[]>;
export type FieldKey = keyof typeof FIELDS;

const mentions = (text: string, field: FieldKey) => FIELDS[field].some((re) => re.test(text));

export type FieldFit = "no_preference" | "open" | "match" | "unknown" | "no_match" | "excluded";

export function fieldFit(text: string | null, studentFields: readonly FieldKey[]): FieldFit {
  if (studentFields.length === 0) return "no_preference";
  if (!text) return "unknown";
  if (/^\s*any\b/i.test(text)) {
    const except = /\bexcept\b(.*)$/i.exec(text)?.[1];
    if (except && studentFields.every((f) => mentions(except, f))) return "excluded";
    return "open";
  }
  if (studentFields.some((f) => mentions(text, f))) return "match";
  const namesAnyField = (Object.keys(FIELDS) as FieldKey[]).some((f) => mentions(text, f));
  return namesAnyField ? "no_match" : "unknown";
}

// ---------- Countries ----------

export const COUNTRY_ALIASES: readonly (readonly string[])[] = [
  ["usa", "us", "united states", "america"],
  ["uk", "united kingdom", "britain", "great britain", "england", "scotland", "wales"],
  ["turkiye", "turkey"],
  ["uae", "united arab emirates", "emirates"],
  ["south korea", "korea"],
  ["saudi arabia", "saudi", "ksa"],
  ["eu", "europe"],
];

/** What "Europe" covers besides records that say "EU" or "Europe". Türkiye has its own chip, so it isn't here. */
const EUROPEAN_COUNTRIES = [
  ...["albania", "andorra", "austria", "belarus", "belgium", "bosnia", "bulgaria", "croatia", "cyprus", "czechia", "czech republic"],
  ...["denmark", "estonia", "finland", "france", "germany", "greece", "hungary", "iceland", "ireland", "italy", "kosovo", "latvia"],
  ...["liechtenstein", "lithuania", "luxembourg", "malta", "moldova", "monaco", "montenegro", "netherlands", "north macedonia", "norway"],
  ...["poland", "portugal", "romania", "serbia", "slovakia", "slovenia", "spain", "sweden", "switzerland", "ukraine"],
];

function aliasesOf(country: string): readonly string[] {
  const n = norm(country);
  const group = COUNTRY_ALIASES.find((names) => names.includes(n)) ?? [n];
  return group.includes("europe") ? [...group, ...EUROPEAN_COUNTRIES, ...aliasesOf("uk")] : group;
}

/** Does the record's country text (e.g. "USA", "Multiple (UK, USA, Japan)") include one of these countries? */
export function countryMatches(recordCountry: string, studentCountries: readonly string[]): boolean {
  const haystack = norm(recordCountry);
  return studentCountries.some((c) => aliasesOf(c).some((alias) => hasPhrase(haystack, alias)));
}

/** US costs are for students who chose the US, or any country. */
export const choseUs = (countries: readonly string[]): boolean => countries.length === 0 || countryMatches("USA", countries);

// ---------- Tests needed ----------

export const ENGLISH_TESTS = ["ielts", "toefl", "pte", "duolingo"] as const;
export const TEST_KEYS = [...ENGLISH_TESTS, "sat", "act", "gre", "gmat", "topik", "hsk", "jlpt", "usat", "hat", "csca"] as const;
export type TestKey = (typeof TEST_KEYS)[number];
export type StudentTests = Partial<Record<TestKey, number>>;

export type TestRequirement = {
  /** Any one of these meets the requirement. */
  anyOf: { test: TestKey; minScore: number | null }[];
  /** "if needed", "where required", "test-flexible": may not apply to this student. */
  conditional: boolean;
  /** The words from the record, for the card. */
  text: string;
};

// Acronyms are matched in capitals only, so the English words "act" or "hat" never count.
// The score follows the name, with only these words between ("TOEFL iBT 90"), or stands in front of it ("6.5 in IELTS").
const TEST_NAME =
  /(?:(?<![\d.])(\d{1,4}(?:\.\d)?)\+?\s+(?:in|on)\s+(?:the\s+)?)?\b(IELTS|TOEFL|PTE|Duolingo|DET|SAT|ACT|GRE|GMAT|TOPIK|HSK|JLPT|USAT|HAT|CSCA)\b(?:(?:[\s:()]|\b(?:iBT|[Aa]cademic|[Oo]verall|[Bb]and|[Ss]core|[Mm]inimum|[Mm]in\.?|at least|with|of)(?![a-z]))*(\d{1,4}(?:\.\d)?))?/g;

/** Splits on ";" into requirements. "none" and "test-optional" parts add nothing. */
export function parseTests(text: string | null): TestRequirement[] {
  if (!text) return [];
  const out: TestRequirement[] = [];
  for (const raw of text.split(";")) {
    const part = raw.trim();
    if (!part || /^(none|no test|not required)\b/i.test(part) || /\b(test[- ]optional|not required)\b/i.test(part)) continue;
    const anyOf: TestRequirement["anyOf"] = [];
    for (const m of part.matchAll(TEST_NAME)) {
      const [, before, name, after] = m;
      const test = (name === "DET" ? "duolingo" : name.toLowerCase()) as TestKey;
      const score = after ?? before;
      if (!anyOf.some((a) => a.test === test)) anyOf.push({ test, minScore: score ? Number(score) : null });
    }
    const namesEnglishTest = anyOf.some((a) => (ENGLISH_TESTS as readonly string[]).includes(a.test));
    if (!namesEnglishTest && /\benglish (test|proficiency|proof)\b/i.test(part)) {
      ENGLISH_TESTS.forEach((test) => anyOf.push({ test, minScore: null }));
    }
    if (anyOf.length === 0) continue; // e.g. "As set by the university": the card shows the text
    out.push({ anyOf, conditional: /\b(if needed|if required|where required|may be required|test[- ]flexible)\b/i.test(part), text: part });
  }
  return out;
}

export type TestStatus = "met" | "score_low" | "missing" | "maybe";

export function testStatus(req: TestRequirement, tests: StudentTests): TestStatus {
  const taken = req.anyOf.filter((a) => tests[a.test] !== undefined);
  if (taken.some((a) => a.minScore === null || (tests[a.test] as number) >= a.minScore)) return "met";
  if (taken.length > 0) return "score_low";
  return req.conditional ? "maybe" : "missing";
}
