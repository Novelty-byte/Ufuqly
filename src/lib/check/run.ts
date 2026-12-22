// One scam check from start to end: the rules, the web checks side by side with one time limit, the verdict, and
// then the explanation. Each step is sent as soon as it is known.
import { linksIn, MAX_LINKS, officialDomains } from "@/core/check/links";
import { matchRecords, type CheckRecord } from "@/core/check/match";
import { evidenceOf, explanationOk, failedStep, linkStep, makeReport, recordStep, ruleStep, searchStep, type CheckEvent, type Step } from "@/core/check/report";
import { scanRules } from "@/core/check/rules";
import { cleanPost, redact } from "@/core/check/text";
import type { LinkCheck, SearchFinding } from "@/core/check/verdict";
import { messages } from "@/messages/en";

/** "web checks longer than 8 s": what isn't back by then counts as not finished. */
export const WEB_MS = 8_000;
export const EXPLAIN_MS = 5_000;

export type CheckDeps = {
  records(): Promise<CheckRecord[]>;
  follow(url: string, signal: AbortSignal): Promise<LinkCheck>;
  /** Gets the post without phone numbers, CNIC numbers and emails. */
  search(post: string, known: ReadonlySet<string>, signal: AbortSignal): Promise<SearchFinding>;
  explain(evidence: string[], signal: AbortSignal): Promise<string>;
  webMs?: number;
  explainMs?: number;
};

/** The result, or null when it fails or the signal ends first. */
function inTime<T>(what: string, promise: Promise<T>, signal: AbortSignal): Promise<T | null> {
  const late = new Promise<null>((resolve) => {
    if (signal.aborted) resolve(null);
    else signal.addEventListener("abort", () => resolve(null), { once: true });
  });
  const done = promise.catch((e: unknown) => {
    // the status and a short message only: an error's body can repeat what was sent
    console.error(`scam check, ${what}:`, (e as { status?: number }).status ?? (e as Error).name);
    return null;
  });
  return Promise.race([done, late]);
}

export async function runCheck(input: string, deps: CheckDeps, emit: (event: CheckEvent) => void): Promise<void> {
  const post = cleanPost(input);
  const steps: Step[] = [];
  const show = (step: Step) => {
    steps.push(step);
    emit({ type: "step", step });
  };

  const rules = scanRules(post);
  show(ruleStep(rules));

  const signal = AbortSignal.timeout(deps.webMs ?? WEB_MS);
  const loading = inTime("records", deps.records(), signal);
  const recordsDone = loading.then((all) => {
    const matched = all && matchRecords(post, all);
    show(matched ? recordStep(matched) : failedStep("records"));
    return { matched, known: officialDomains((all ?? []).map((r) => r.url)) };
  });
  const following = inTime("links", Promise.all(linksIn(post).slice(0, MAX_LINKS).map((url) => deps.follow(url, signal))), signal);
  const linksDone = Promise.all([following, recordsDone]).then(([links, { matched, known }]) => {
    show(links ? linkStep(links, matched ?? [], known) : failedStep("links"));
    return links;
  });
  const searchDone = recordsDone
    .then(({ known }) => inTime("search", deps.search(redact(post), known, signal), signal))
    .then((search) => {
      show(search ? searchStep(search) : failedStep("search"));
      return search;
    });
  const [{ matched, known }, links, search] = await Promise.all([recordsDone, linksDone, searchDone]);

  const report = makeReport({ rules, records: matched ?? [], links: links ?? [], search, finished: matched !== null && links !== null }, known);
  emit({ type: "report", report });

  const evidence = evidenceOf(report, steps);
  const limit = AbortSignal.timeout(deps.explainMs ?? EXPLAIN_MS);
  const text = await inTime("explanation", deps.explain(evidence, limit), limit);
  emit({ type: "explanation", text: text && explanationOk(text, evidence) ? text : messages.check.explain[report.verdict] });
}
