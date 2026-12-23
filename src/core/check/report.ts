// The scam check in words: each step as the student sees it, the verdict card, the evidence Gemini explains,
// and extra 5, the warning for WhatsApp.
import type { Messages } from "@/messages/en";
import { checkReply } from "../chat/reply-check";
import type { STEPS } from "./limits";
import { domainOf, hostOf, isOfficial, URL_IN_TEXT } from "./links";
import type { CheckRecord } from "./match";
import type { RuleHit } from "./rules";
import { redact } from "./text";
import { decide, recordOfLinks, type Findings, type LinkCheck, type SearchFinding, type Verdict } from "./verdict";

export type StepId = (typeof STEPS)[number];
export type Step = { id: StepId; state: "done" | "bad" | "failed"; lines: { text: string; url?: string }[] };

export type Sign = { text: string; share: string };
/** `warning` is the text for WhatsApp, only with "Likely scam" and "Be careful". */
export type Report = { verdict: Verdict; signs: Sign[]; official: { name: string; url: string } | null; finished: boolean; warning: string | null };

/** What POST /api/check streams, one JSON object a line. */
export type CheckEvent =
  | { type: "post"; text: string }
  | { type: "step"; step: Step }
  | { type: "report"; report: Report }
  | { type: "explanation"; text: string }
  | { type: "unreadable" }
  | { type: "failed" };

type Known = ReadonlySet<string>;

function ruleSign({ rule, quote }: RuleHit, m: Messages): Sign {
  const t = m.check;
  const text = t.signs[rule](quote);
  return { text, share: rule === "short_link" ? t.signs.shareShortLink : text };
}

/** `contest`: the one whose own entry fee the post asks for (fee.ts). */
export const ruleStep = (hits: readonly RuleHit[], m: Messages, contest: CheckRecord | null = null): Step => ({
  id: "rules",
  state: hits.length > 0 ? "bad" : "done",
  lines: [
    ...(contest ? [{ text: m.check.lines.contestFee(contest.name, contest.fee ?? "") }] : []),
    ...(hits.length > 0 ? hits.map((h) => ({ text: ruleSign(h, m).text })) : [{ text: contest ? m.check.lines.noOtherSigns : m.check.lines.noSigns }]),
  ],
});

export const recordStep = (records: readonly CheckRecord[], m: Messages): Step => ({
  id: "records",
  state: "done",
  lines: records.length > 0 ? records.map((r) => ({ text: m.check.lines.record(r.name, hostOf(r.url)), url: r.url })) : [{ text: m.check.lines.noRecord }],
});

function linkLine(link: LinkCheck, records: readonly CheckRecord[], known: Known, t: Messages["check"]): string {
  const host = hostOf(link.finalUrl);
  if (link.status === "private") return t.lines.linkPrivate;
  if (link.status === "failed") return t.lines.linkFailed(host);
  const ours = records.some((r) => domainOf(hostOf(r.url)) === domainOf(host));
  const line = ours ? t.lines.linkRecord(host) : isOfficial(host, known) ? t.lines.linkOfficial(host) : t.lines.linkOff(host);
  return hostOf(link.url) === host ? line : t.lines.linkMoved(hostOf(link.url), line);
}

export const linkStep = (links: readonly LinkCheck[], records: readonly CheckRecord[], known: Known, m: Messages): Step => ({
  id: "links",
  state: links.some((l) => l.status === "private" || (l.status === "opened" && !isOfficial(hostOf(l.finalUrl), known))) ? "bad" : "done",
  lines: links.length > 0 ? links.map((l) => ({ text: linkLine(l, records, known, m.check) })) : [{ text: m.check.lines.noLink }],
});

/** `known`: the post names one of our records, so its official page isn't something the search had to find. */
export const searchStep = ({ official, warnings, named }: SearchFinding, known: boolean, { check: t }: Messages): Step => ({
  id: "search",
  state: warnings.length > 0 ? "bad" : "done",
  lines: [
    ...warnings.map((w) => ({ text: t.lines.searchWarning(w.claim, hostOf(w.url)), url: w.url })),
    ...(official ? [{ text: t.lines.searchOfficial(hostOf(official.url)), url: official.url }] : []),
    ...(warnings.length === 0 ? [{ text: !named ? t.lines.searchNoName : official || known ? t.lines.searchClean : t.lines.searchNothing }] : []),
  ],
});

export const failedStep = (id: StepId, m: Messages): Step => ({ id, state: "failed", lines: [{ text: m.check.lines.failed }] });

export function makeReport(findings: Findings, known: Known, m: Messages): Report {
  const t = m.check;
  const { rules, records, links, search, finished } = findings;
  const signs: Sign[] = [...rules.map((hit) => ruleSign(hit, m)), ...(search?.warnings ?? []).map((w) => ({ text: t.signs.web(w.claim), share: t.signs.web(w.claim) }))];
  // A link that leaves the official sites isn't a rule, but next to another sign it is worth saying.
  const offsite = links.find((l) => l.status === "opened" && !isOfficial(hostOf(l.finalUrl), known));
  if (signs.length > 0 && offsite) signs.push({ text: t.signs.offsite(hostOf(offsite.finalUrl)), share: t.signs.shareOffsite });
  const record = recordOfLinks(findings, known) ?? records[0];
  const official = record ? { name: record.name, url: record.url } : search?.official ? { name: search.official.title, url: search.official.url } : null;
  const verdict = decide(findings, known);
  const warning = verdict === "scam" || verdict === "careful" ? whatsappWarning(verdict, signs, official, t) : null;
  return { verdict, signs, official, finished: finished && search !== null, warning };
}

/** Only what code found, in words: all that Gemini gets for the explanation. */
export function evidenceOf(report: Report, steps: readonly Step[], { check: t }: Messages): string[] {
  const verdict = t.verdicts[report.verdict];
  return [`${verdict.title}. ${verdict.text}`, ...report.signs.map((s) => s.text), ...steps.flatMap((s) => s.lines.map((l) => l.text)), ...(report.official ? [t.officialFor(report.official.name)] : [])];
}

const CALLS_IT_SAFE = /\b(?:safe|legit|legitimate|genuine|trustworthy|trusted|authentic|not a scam|no risk|mehfooz|bharosemand|qabil-e-bharosa|scam (?:nahi|nahin)|(?:yeh|ye) (?:\w+ ){0,2}asli (?:hai|he))\b/i;
const CALLS_IT_SCAM = /\b(?:(?:is|are|it's|as|confirm\w*)\s+(?:\w+\s+){0,3}?(?:scam|scams|fraud|fraudulent|fake)|(?:scam|fraud|fake|farzi|dhoka)\s+(?:hai|he|hain))\b/i;
const TELLS_TO_GIVE = /\b(?:pay|send|share|give|transfer|deposit|submit|bhej\w*|jama kar\w*|ada kar\w*|(?:paise|fees?|raqam|documents|cnic|number) (?:\w+ )?(?:dein|de))\b/i;
const NEGATED = /\b(?:never|not|don't|don’t|do not|won't|avoid|without|before|until|instead of|na|nahi|nahin|mat|bina|baghair|pehle|jab tak|bajaye)\b/i;

/**
 * The chat's reply check on an explanation, with the evidence as the only source. An explanation has to be
 * able to say "the post asks for money by EasyPaisa", so it is judged on what it tells the student to do
 * instead: never to pay or hand over anything, and never that something is safe.
 */
export function explanationOk(text: string, evidence: readonly string[], m: Messages): boolean {
  const { failures } = checkReply(text, {
    kind: "question", student_message: "", recent_turns: [], known_facts: [], understood_now: [], changed: [], refused: [], next_question: "", steer_back: false, records: [], result_clock: [], app_facts: [...evidence],
  }, m);
  if (failures.some((f) => f !== "sensitive")) return false;
  if (CALLS_IT_SAFE.test(text)) return false;
  // stronger than the verdict: "Be careful" means there are warnings, not that this post is proven to be a scam
  if (CALLS_IT_SCAM.test(text) && !evidence[0]?.startsWith(m.check.verdicts.scam.title)) return false;
  return text.split(/(?<=[.!?])\s+/).every((s) => !TELLS_TO_GIVE.test(s) || NEGATED.test(s) || /\b(?:post|message|offer|sender|agent|it)\b[^.!?]*\b(?:ask|want|tell|request|demand|say|mang\w*|keht\w*|chaht\w*)s?\b/i.test(s));
}

/** Extra 5: the signs and the official link, ready for a family group. No link from the post itself, so nobody opens it. */
function whatsappWarning(verdict: Verdict, signs: readonly Sign[], official: Report["official"], t: Messages["check"]): string {
  const clean = (text: string) => redact(text).replace(URL_IN_TEXT, "").trim();
  return [t.share.title(t.verdicts[verdict].title), ...signs.map((s) => `- ${clean(s.share)}`), official ? t.share.official(official.url) : t.share.none].join("\n");
}
