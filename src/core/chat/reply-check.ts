// Code checks every reply before it is shown (UFUQLY_BUILD_NOTES.md section 5, step 5). Every link, date,
// amount, percentage and name must appear in what code gave Gemini; no question of its own; nothing
// asking for a CNIC, phone, address or money; no promises; short. A failed check means the template reply.
import type { Messages } from "@/messages/en";
import { COUNTRY_ALIASES, norm } from "../requirements";
import type { ReplyContext } from "./reply";

export type ReplyFailure =
  | "empty"
  | "too_long"
  | "question"
  | "link"
  | "number"
  | "date"
  | "relative_date"
  | "money"
  | "name"
  | "uncovered"
  | "sensitive"
  | "promise"
  | "varies_date";

export type ReplyCheck = { ok: boolean; failures: ReplyFailure[] };

export const MAX_WORDS = 60;
export const MAX_WORDS_QUESTION = 120;

const TLDS =
  "com|org|net|edu|gov|int|info|io|ai|app|co|ac|uk|pk|us|de|tr|cn|kr|jp|ca|au|sa|ae|eu|fr|nl|se|ch|it|es|hk|sg|my|nz|ie|be|at|dk|fi|no|hu|pl|cz|ru|in|qa";
const URL_RE = new RegExp(
  String.raw`(?:https?:\/\/[^\s<>()"']+|www\.[^\s<>()"']+|\b(?:[a-z0-9-]+\.)+(?:${TLDS})\b(?:\/[^\s<>()"']*)?)`,
  "gi",
);
const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

function parseLink(raw: string): { host: string; path: string } {
  const s = raw.toLowerCase().replace(/[.,;:!?)\]'"]+$/, "").replace(/^https?:\/\//, "").replace(/^www\./, "");
  const slash = s.indexOf("/");
  return slash === -1 ? { host: s, path: "" } : { host: s.slice(0, slash), path: s.slice(slash).replace(/\/+$/, "") };
}

const canonicalNumber = (s: string) => String(Number(s.replace(/,/g, "")));
const numbersIn = (text: string) => [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => canonicalNumber(m[0]));

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const ABBR: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MONTH_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\b\.?/gi;

type DateRef = { month: number; day?: number; year?: number };

function datesIn(text: string): DateRef[] {
  const dates: DateRef[] = [];
  for (const m of text.matchAll(MONTH_RE)) {
    const word = m[1];
    const lower = word.toLowerCase();
    if (lower === "may" && word !== "May") continue; // the verb, not the month
    const before = text.slice(0, m.index);
    const after = text.slice(m.index + m[0].length);
    const dayBefore = /(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?$/i.exec(before);
    const dayAfter = /^\s+(?:(?:ki|ke|ko)\s+)?(\d{1,2})(?:st|nd|rd|th)?(?!\d)/i.exec(after);
    const year = /^\s*(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?(\d{4})\b/i.exec(after);
    const isAbbr = !MONTHS.includes(lower);
    if (isAbbr && !dayBefore && !dayAfter && !year) continue; // "Mar" alone isn't a date
    const day = dayBefore?.[1] ?? dayAfter?.[1];
    dates.push({
      month: isAbbr ? ABBR[lower] : MONTHS.indexOf(lower) + 1,
      ...(day ? { day: Number(day) } : {}),
      ...(year ? { year: Number(year[1]) } : {}),
    });
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) dates.push({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) });
  return dates;
}

const RELATIVE_RE =
  /\b(tomorrow|yesterday|tonight|next week|next month|this week|this month|last week|last month|this weekend|next weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|kal|parson|(?:agl[aeiy]+|pichh?l[aeiy]+|is) (?:haft[aey]+|mahin[aey]+)|peer (?:ko|tak)|mangal|budh|jumeraat|jumerat|juma|itwar|sanichar)\b/gi;
/** Months written the Urdu way. Records write them in English, so one of these is never from a record. */
const URDU_MONTH_RE = /\b(?:janwari|farwari|aprail|julai|agast|sitambar|aktubar|navambar|disambar)\b/i;

const MONEY_RE =
  /(\$|£|€|₹|\b(?:rs|pkr|usd|gbp|eur|aed|sar|dollars?|rupees?|rupay[ae]?|rupiya|lakhs?|laakh|crores?|karor|hazaa?r|euros?|pounds?|thousand|million|billion|hundred)\b|\b\d+(?:\.\d+)?\s?k\b)/gi;
function moneyKey(raw: string): string {
  const w = raw.toLowerCase().replace(/^[\d.\s]+k$/, "k");
  if (["$", "usd", "dollar", "dollars"].includes(w)) return "usd";
  if (["£", "gbp", "pound", "pounds"].includes(w)) return "gbp";
  if (["€", "eur", "euro", "euros"].includes(w)) return "eur";
  if (["₹", "rs", "pkr", "rupee", "rupees", "rupay", "rupaya", "rupaye", "rupiya"].includes(w)) return "pkr";
  if (w === "laakh") return "lakh";
  if (w === "karor") return "crore";
  if (w === "hazar" || w === "hazaar") return "thousand";
  return w.replace(/s$/, "");
}
const moneyIn = (text: string) => [...text.matchAll(MONEY_RE)].map((m) => moneyKey(m[0]));

const WORD_RE = /[\p{L}\p{N}]+/gu;
const tokensOf = (text: string) => [...text.matchAll(WORD_RE)].map((m) => norm(m[0])).filter(Boolean);

// Capitalised words that aren't names of programmes, or are the app's own words.
const ALLOW = new Set(
  (
    "i ufuqly pakistan pakistani english urdu class part ii matric intermediate inter fsc fa ics hssc ssc o a as a2 level levels " +
    "igcse gcse ibcc hec board boards pre medical engineering commerce humanities general science computer arts bachelor bachelors " +
    "master masters degree mbbs bba bs bsc scholarship scholarships university universities college colleges school programme " +
    "programmes program programs competition competitions olympiad olympiads award awards grant grants ielts toefl pte duolingo sat ok okay " +
    "aap aapka aapki aapke apka apki apke main mein roman inshallah shukriya zabardast result deadline plan marks year link official website test fee cycle"
  ).split(" "),
);
// Famous programmes Gemini might name from memory: checked even at the start of a sentence.
const GUARD = new Set(
  (
    "chevening fulbright erasmus rhodes gates commonwealth clarendon stipendium hungaricum knight hennessy schwarzman weidenfeld " +
    "hoffmann eiffel vanier daad mext kaust csc gks aga khan ehsaas peef usaid mastercard harvard stanford oxford cambridge mit yale princeton"
  ).split(" "),
);
const SKIP_NAMES = new Set([...MONTHS, ...Object.keys(ABBR), "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "rs", "pkr", "usd", "gbp", "eur", "aed", "sar", "cnic", "nicop", "otp", "iban", "pin"]);

function atSentenceStart(text: string, index: number): boolean {
  const before = text.slice(0, index).replace(/[ \t"'“”‘’(\[*_]+$/, "");
  return before === "" || /[.!?…\n]$/.test(before);
}

const NOT_COVERED_UR =
  /\b(?:nahi|nahin|nai)\b[^.!?]*\b(?:record|maloomat|information|details?|mil[ai])\b|\b(?:record|maloomat|information|details?)\b[^.!?]*\b(?:nahi|nahin|nai)\b/i;
const NOT_COVERED =
  /\b(?:don't|don’t|do not|doesn't|doesn’t|does not|didn't|did not) have\b|\bno (?:record|information|details)\b|\bnot in (?:my|our) records?\b|\b(?:couldn't|couldn’t|could not|can't|can’t|cannot) find\b|\bnot covered\b/i;
const SENSITIVE =
  /\b(?:cnic|nicop|b-?form|id card|passport number|phone number|mobile number|contact number|whats\s?app|(?:home|postal|your|email|e-mail) address|e-?mail|bank (?:account|details|transfer)|account number|iban|jazz\s?cash|easy\s?paisa|password|otp|pin code|shanakhti card|ghar ka (?:pata|address)|apn[aei] (?:email|number|address|pata))\b/i;
const MONEY_REQUEST = /\b(?:pay|send|transfer|deposit)\b.*\b(?:money|fees?|amount|payment|rs|pkr|rupees?|dollars?|usd)\b/i;
const MONEY_REQUEST_UR =
  /\b(?:paise|paisay|raqam|fees?|rs|pkr|rupay[ae]?|amount|payment)\b.*\b(?:bhej\w*|jama (?:kar\w*|karw\w*)|ada kar\w*|transfer kar\w*|send kar\w*|pay kar\w*|de ?d?(?:ein|ijiye))\b/i;
const NEGATION = /\b(?:never|not|don't|don’t|do not|won't|won’t|will not|no|without|avoid|nahi|nahin|nai|na|mat|bina|baghair)\b/i;
/** A promise in Roman Urdu: a sure word beside getting it, or "aap ko scholarship mil jayegi". */
const SURE_UR = /\b(?:pakk[aio]|zar(?:oo|u)r|yaqeenan|yaqeeni|100%|lazmi)\b/i;
const GETS_UR = /\b(?:mil ?(?:ja\w*|eg[aei]\w*)|milen?g[aei]|select (?:ho|kar)\w*|jeet (?:ja|l)\w*|jeeten?g\w*|kamyab ho\w*|admission ho\w*)\b/i;
const PRIZE_UR = /\b(?:scholarship|seat|admission|award|prize|yeh|ye)\b[^.!?]*\b(?:mil ?(?:ja(?:ye?|e)?g[aei]|eg[aei])|milen?g[aei])\b/i;
const HEDGED_UR = /\b(?:agar|shayad|sakt[aei]|nahi|nahin|nai)\b/i;
const PROMISE =
  /\bguarantee[ds]?\b|\byou(?:'ll|’ll| will) (?:definitely |surely |certainly )?(?:(?:get|win|receive) (?:it|this|that|the (?:scholarship|award|prize|seat)|a (?:scholarship|seat|place)|admission|selected|accepted|in)|be (?:selected|accepted|admitted|awarded|chosen))\b|\b100% (?:chance|sure|certain)\b|\b(?:sure|certain|bound) to (?:get|win|be selected)\b|\bdefinitely (?:get|win)\b/i;
const DEADLINE_WORDS = /\b(?:deadline|apply by|due|closes?|last date|aakhri (?:date|tareekh)|band ho\w*)\b/i;
const GENERIC_NAME_WORDS = new Set(
  "scholarship scholarships programme programmes program programs award awards university universities international government national pakistan pakistani fund foundation college competition olympiad school students student financial grant grants merit need based undergraduate graduate".split(
    " ",
  ),
);

function collectStrings(value: unknown, out: string[]): string[] {
  if (typeof value === "string") out.push(value);
  else if (typeof value === "number") out.push(String(value));
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

/** Everything code gave Gemini, except the student's own words and earlier turns. */
export function trustedText(ctx: ReplyContext): string {
  const trusted: Partial<ReplyContext> = { ...ctx };
  delete trusted.student_message;
  delete trusted.recent_turns;
  return collectStrings(trusted, []).join("\n");
}

const hasPhrase = (haystack: string, phrase: string) => ` ${haystack} `.includes(` ${phrase} `);

/** Each record's distinctive name words: not generic, and not shared with another passed record. */
function distinctiveWords(names: readonly string[]): string[][] {
  const words = names.map((n) => new Set(norm(n).split(" ").filter((w) => w.length >= 4 && !GENERIC_NAME_WORDS.has(w))));
  return words.map((own, i) => [...own].filter((w) => !words.some((other, j) => j !== i && other.has(w))));
}

export function checkReply(reply: string, ctx: ReplyContext, m: Messages): ReplyCheck {
  const failures = new Set<ReplyFailure>();
  const text = reply.trim();
  if (!text) return { ok: false, failures: ["empty"] };

  const trusted = trustedText(ctx);
  const trustedNorm = norm(trusted);

  // Length.
  if (text.split(/\s+/).length > (ctx.kind === "question" ? MAX_WORDS_QUESTION : MAX_WORDS)) failures.add("too_long");

  // Links and emails.
  const trustedLinks = [...trusted.matchAll(URL_RE)].map((m) => parseLink(m[0]));
  for (const m of text.matchAll(URL_RE)) {
    const link = parseLink(m[0]);
    const known = trustedLinks.some((t) => t.host === link.host && (link.path === "" || t.path === link.path || t.path.startsWith(`${link.path}/`)));
    if (!known) failures.add("link");
  }
  for (const m of text.matchAll(EMAIL_RE)) if (!trusted.toLowerCase().includes(m[0].toLowerCase())) failures.add("link");
  const plain = text.replace(EMAIL_RE, " ").replace(URL_RE, " ");

  // A question of its own.
  if (/[?？؟]/.test(plain)) failures.add("question");

  // Numbers, percentages and dates.
  const trustedNumbers = new Set(numbersIn(trusted));
  if (numbersIn(plain).some((n) => !trustedNumbers.has(n))) failures.add("number");
  if (/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(plain)) failures.add("date");
  const trustedDates = datesIn(trusted);
  for (const d of datesIn(plain)) {
    const match = trustedDates.some((t) => t.month === d.month && (d.day === undefined || t.day === d.day) && (d.year === undefined || t.year === d.year));
    if (!match) failures.add("date");
  }
  for (const m of plain.matchAll(RELATIVE_RE)) if (!hasPhrase(trustedNorm, norm(m[0]))) failures.add("relative_date");

  if (URDU_MONTH_RE.test(plain)) failures.add("date");

  // Money.
  const trustedMoney = new Set(moneyIn(trusted));
  if (moneyIn(plain).some((k) => !trustedMoney.has(k))) failures.add("money");

  // Names: capitalised words must come from the context (or the student's own question, if the reply
  // says it has no record for it).
  const trustedTokens = new Set(tokensOf(trusted));
  for (const group of COUNTRY_ALIASES) {
    if (group.some((alias) => hasPhrase(trustedNorm, alias))) group.forEach((alias) => alias.split(" ").forEach((w) => trustedTokens.add(w)));
  }
  const studentTokens = new Set(tokensOf(ctx.student_message));
  let uncovered = false;
  for (const m of plain.matchAll(WORD_RE)) {
    const word = m[0];
    if (!/^\p{Lu}/u.test(word)) continue;
    const key = norm(word);
    if (!key || SKIP_NAMES.has(key)) continue;
    const allCaps = word.length >= 2 && word === word.toUpperCase();
    if (atSentenceStart(plain, m.index) && !allCaps && !GUARD.has(key)) continue;
    if (trustedTokens.has(key) || ALLOW.has(key)) continue;
    if (studentTokens.has(key)) uncovered = true;
    else failures.add("name");
  }
  if (uncovered && !NOT_COVERED.test(plain) && !NOT_COVERED_UR.test(plain)) failures.add("uncovered");

  // Safety and promises, sentence by sentence.
  const sentences = plain.split(/(?<=[.!?])\s+|\n+/);
  for (const s of sentences) {
    if ((SENSITIVE.test(s) || MONEY_REQUEST.test(s) || MONEY_REQUEST_UR.test(s)) && !NEGATION.test(s)) failures.add("sensitive");
    if (((SURE_UR.test(s) && GETS_UR.test(s)) || PRIZE_UR.test(s)) && !HEDGED_UR.test(s)) failures.add("promise");
  }
  if (PROMISE.test(plain)) failures.add("promise");

  // A record whose deadline varies by university has no date to give as its deadline.
  const varies = (r: Record<string, string>) => r.deadline === m.chat.record.deadlineVaries;
  if (ctx.records.some(varies)) {
    const words = distinctiveWords(ctx.records.map((r) => r.name));
    for (const s of sentences) {
      if (datesIn(s).length === 0) continue;
      const sNorm = norm(s);
      let refs = ctx.records.filter((_, i) => words[i].some((w) => hasPhrase(sNorm, w)));
      if (refs.length === 0 && ctx.records.length === 1 && DEADLINE_WORDS.test(s)) refs = ctx.records;
      if (refs.some(varies) && !refs.some((r) => !varies(r))) failures.add("varies_date");
    }
  }

  return { ok: failures.size === 0, failures: [...failures] };
}
