// Step 1 of the scam check: the rules, in code. Any hit makes the verdict "Likely scam", and nothing found
// on the web can overturn it. The one exception is a contest's own entry fee (fee.ts). `text` is a post that went through cleanPost.
import { isShortLink, linksIn, URL_IN_TEXT } from "./links";
import { MOBILE, redact } from "./text";

export const RULES = ["fee", "wallet", "mobile", "short_link", "guarantee", "pressure"] as const;
export type RuleId = (typeof RULES)[number];
/** `quote` is the post's own words, already free of numbers that belong to a person. */
export type RuleHit = { rule: RuleId; quote: string };

const MONEY = String.raw`(?:\b(?:rs|pkr|usd|aed|sar|eur|gbp)\b\.?|us\$|[$£€₨])\s?\d`;
const FEE = String.raw`(?:fees?|charges|payment|deposit)\b`;
const FEE_KIND = "processing|registration|confirmation|application|apply|admission|visa|file|documents?|documentation|service|consultancy|consultation|agent|agency|booking|seat|security|advance|admin|administration|verification|form|test|entry|legali[sz]ation|courier|refundable|nominal|small|minor|token|one[- ]?time|official|upfront";

const FEE_PATTERNS = [
  String.raw`\b(?:${FEE_KIND})[\s-]+${FEE}`,
  String.raw`\b${FEE}[\s:=–-]*(?:is |are |of |only |just )*${MONEY}`,
  String.raw`${MONEY}[\d,.]*k?(?:\/-)?\s+(?:as |in |for )?(?:an? |the )?(?:\w+ )?${FEE}`,
  String.raw`\bcharg(?:e|es|ing)\b[^.!?\n]{0,20}?${MONEY}`,
  String.raw`\b(?:pay|send|transfer|deposit|submit)\b[^.!?\n]{0,40}?(?:${MONEY}|\b(?:fees?|charges|money|rupees|dollars)\b)`,
  String.raw`\bfees?\s+(?:jama|ada|bhej)\w*`,
  String.raw`(?:پروسیسنگ|رجسٹریشن|کنفرمیشن|درخواست|داخلہ)\s*فیس|فیس\s*(?:جمع|ادا|بھیج)`,
].map((source) => new RegExp(source, "gi"));

// "No application fee", "HEC does not charge any fee": only words about paying may stand between the two.
const NOT_CHARGED = /(?:\b(?:no|without|zero|free of|waives?|waived)|\b(?:not|never)\s+(?:have to\s+|need to\s+)?(?:charge|ask|pay|require|collect|take|demand)s?|n't\s+(?:have to\s+|need to\s+)?(?:charge|ask|pay|require|collect|take|demand)s?|\b(?:not|never)|n't)(?:\s+(?:any|an?|the|you|anyone|students|applicants|for|to|have|need|kind|of|pay|hidden|upfront|application|processing|registration|admission|visa|and|or|fees?|charges|[/,]))*\s*$/i;
const NOT_CHARGED_AFTER = /^\s*(?:is |are |was |:|-|–|=)*\s*(?:not (?:required|charged|needed|applicable)|waived|waivers?|exemptions?|free\b|nil\b|none\b|zero\b|n\/a|0\b(?![.,]?\d))/i;
// What a scholarship pays for: "covers tuition, visa fee and flights".
const COVERED = /\b(?:covers?|covering|covered|includes?|including|reimburses?|reimbursed|waives?|benefits)\b[^.!?\n]*$/i;
const PROGRAMME = String.raw`\b(?:we|scholarship|programme|program|university|government|fund|award|sponsors?|it)\s+(?:will |also |fully )*`;
const PROGRAMME_PAYS = new RegExp(`${PROGRAMME}$`, "i");
const PROGRAMME_PAYS_FOR = new RegExp(String.raw`${PROGRAMME}pays?\b[^.!?\n]*$`, "i");
const ASKS = /\b(?:pay|send|transfer|deposit|submit)\b/i;

/** The sentence around a match, split at the match. */
function around(text: string, index: number, length: number): { before: string; after: string } {
  const before = text.slice(0, index);
  const start = Math.max(...[...before.matchAll(/[.!?\n](?=\s|$)|\n/g)].map((m) => m.index + 1), 0);
  return { before: before.slice(start), after: /^[^!?\n]*/.exec(text.slice(index + length))?.[0] ?? "" };
}

function isFee(text: string, m: RegExpExecArray): boolean {
  const { before, after } = around(text, m.index, m[0].length);
  if (/\b(?:no|without|free|any)\s+(?:\w+\s+)?(?:fees?|charges)$/i.test(m[0]) && !/\d/.test(m[0]) && !/^(?:pay|send)\b.*\bany\b/i.test(m[0])) return false;
  if (NOT_CHARGED.test(before) || NOT_CHARGED_AFTER.test(after)) return false;
  if (/^(?:pay|send|transfer|deposit|submit)\b/i.test(m[0])) return !PROGRAMME_PAYS.test(before);
  if (/\btuition\s*$/i.test(before) || PROGRAMME_PAYS_FOR.test(before)) return false;
  const amountAfter = new RegExp(String.raw`^[\s:=–-]*(?:is |are |of |only )*${MONEY}`, "i").test(after);
  return !COVERED.test(before) || ASKS.test(before) || amountAfter;
}

const NOT_BEFORE = /(?:\b(?:no|not|never|cannot|without)|n't)(?:\s+\w+){0,3}\s*$/i;
/** "will never ask you to pay through JazzCash" */
const NEVER_PAY = /(?:\b(?:not|never)|n't)\s+(?:ask|pay|send|use|accept|take|charge)[^,.!?\n]*$/i;
const always = () => true;
const notNegated = (text: string, m: RegExpExecArray) => !NOT_BEFORE.test(around(text, m.index, 0).before);

/** Rules read from the words alone; the short link rule reads the links. */
const WORD_RULES: Record<Exclude<RuleId, "short_link">, { patterns: RegExp[]; counts: (text: string, m: RegExpExecArray) => boolean }> = {
  fee: { patterns: FEE_PATTERNS, counts: isFee },
  wallet: { patterns: [/\bjazz\s?cash\b|\beasy\s?p[ae]i?sa\b|ایزی\s*پیسہ|جاز\s*کیش/gi], counts: (text, m) => !NEVER_PAY.test(around(text, m.index, 0).before) },
  mobile: { patterns: [MOBILE, /\bwhats\s?app\b[^\d\n+]{0,25}\+?\d(?:[\s().-]*\d){8,14}/gi], counts: always },
  guarantee: {
    patterns: [
      /\bguarantee[ds]?\b|\bguaranty\b|گارنٹی/gi,
      /\b(?:100|hundred)\s*(?:%|percent)\s*(?:\w+\s+)?(?:selection|success|sure|acceptance|approval|approved|admission|visa|confirm(?:ed)?|result|chance|placement)\b/gi,
      /\bsure\s?shot\b|\bconfirmed?\s+(?:selection|scholarship|visa)\b/gi,
    ],
    counts: notNegated,
  },
  pressure: {
    patterns: [
      /\b(?:with)?in\s+(?:the\s+)?(?:next\s+)?(?:\d{1,2}|one|two|twenty[- ]four|forty[- ]eight)\s*-?\s*(?:hours?|hrs?)\b/gi,
      /\b(?:only|last|just|few)\s+(?:\w+\s+)?(?:seats?|slots?|spots?)\b(?:\s+(?:left|remaining|available))?|\b(?:seats?|slots?|spots?)\s+(?:are\s+)?(?:filling|going|running)\b/gi,
      /\bhurry\b|\bact\s+(?:now|fast|quickly)\b|\btoday\s+only\b|\blast\s+chance\b|\bbefore\s+it'?s\s+too\s+late\b|\bjaldi\s+(?:kar|apply)\w*|گھنٹے|جلدی\s*کریں/gi,
    ],
    counts: (text, m) => {
      const { before, after } = around(text, m.index, m[0].length);
      // "You will get a confirmation email within 24 hours" isn't pressure.
      return !/^(?:with)?in\b/i.test(m[0]) || !/\b(?:receive|get|repl(?:y|ies)|respond|response|email|hear back|contact you)\b/i.test(before) || /\b(?:pay|seat|cancel|lose|expire)/i.test(before + after);
    },
  },
};

/** Up to the end of its sentence. "Rs. 500" isn't an end. */
const sentenceEnd = (after: string) => after.split(/(?<!\b(?:rs|no))\.(?=\s)/i)[0];
const withoutLinks = (text: string) => text.replace(URL_IN_TEXT, (url) => " ".repeat(url.length));

const QUOTE_MAX = 70;

/** The match with a few words on each side, on one line. */
function quote(text: string, m: RegExpExecArray): string {
  const { before, after: rest } = around(text, m.index, m[0].length);
  const after = sentenceEnd(rest);
  const room = Math.max(0, QUOTE_MAX - m[0].length);
  const head = before.length > room / 2 ? before.slice(-Math.floor(room / 2)).replace(/^\S*\s/, "") : before;
  const tail = after.length > room / 2 ? after.slice(0, Math.floor(room / 2)).replace(/\s\S*$/, "") : after;
  return redact(`${head}${m[0]}${tail}`).replace(/\s+/g, " ").replace(/^[\s.,!?:;-]+|[\s,:;-]+$/g, "");
}

/** Every sentence that asks for a fee, for the one exception (fee.ts). */
export function feeSentences(text: string): string[] {
  const words = withoutLinks(text);
  const { patterns, counts } = WORD_RULES.fee;
  return patterns.flatMap((pattern) =>
    [...words.matchAll(pattern)].filter((m) => counts(words, m)).map((m) => {
      const { before, after } = around(words, m.index, m[0].length);
      return `${before}${m[0]}${sentenceEnd(after)}`;
    }),
  );
}

/** Every rule the post breaks, once each, with the words that broke it. */
export function scanRules(text: string): RuleHit[] {
  const words = withoutLinks(text);
  return RULES.flatMap((rule): RuleHit[] => {
    if (rule === "short_link") {
      const link = linksIn(text).find(isShortLink);
      return link ? [{ rule, quote: redact(link).replace(/^https?:\/\//, "") }] : [];
    }
    const { patterns, counts } = WORD_RULES[rule];
    for (const pattern of patterns) {
      // a number inside a link (wa.me/92300...) counts too
      const source = rule === "mobile" ? text : words;
      for (const m of source.matchAll(pattern)) if (counts(source, m)) return [{ rule, quote: rule === "mobile" ? "" : quote(source, m) }];
    }
    return [];
  });
}
