// One scam check from start to end: the rules, the web checks side by side with one time limit, the verdict, and
// then the explanation. Each step is sent as soon as it is known.
import { contestFee } from "@/core/check/fee";
import { linksIn, MAX_LINKS, officialDomains } from "@/core/check/links";
import { matchRecords, type CheckRecord } from "@/core/check/match";
import { evidenceOf, explanationOk, failedStep, linkStep, makeReport, recordStep, ruleStep, searchStep, type CheckEvent, type Step } from "@/core/check/report";
import { scanRules } from "@/core/check/rules";
import { cleanPost, redact } from "@/core/check/text";
import type { LinkCheck, SearchFinding } from "@/core/check/verdict";
import type { Messages } from "@/messages/en";

/** "web checks longer than 8 s": what isn't back by then counts as not finished. */
export const WEB_MS = 8_000;
export const EXPLAIN_MS = 5_000;

export type CheckDeps = {
  messages: Messages;
  records(): Promise<CheckRecord[]>;
  follow(url: string, signal: AbortSignal): Promise<LinkCheck>;
  /** Gets the post without phone numbers, CNIC numbers and emails, and the record it names. */
  search(post: string, record: CheckRecord | null, known: ReadonlySet<string>, signal: AbortSignal): Promise<SearchFinding>;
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
  const m = deps.messages;
  const steps: Step[] = [];
  const show = (step: Step) => {
    steps.push(step);
    emit({ type: "step", step });
  };

  let rules = scanRules(post);
  const urls = linksIn(post).slice(0, MAX_LINKS);
  // A fee may be a real contest's own: with a link in the post, this step waits for the records and the link.
  const feeWaits = urls.length > 0 && rules.some((r) => r.rule === "fee");
  if (!feeWaits) show(ruleStep(rules, m));

  const signal = AbortSignal.timeout(deps.webMs ?? WEB_MS);
  const loading = inTime("records", deps.records(), signal);
  const recordsDone = loading.then((all) => {
    const matched = all && matchRecords(post, all);
    show(matched ? recordStep(matched, m) : failedStep("records", m));
    return { matched, known: officialDomains((all ?? []).map((r) => r.url)) };
  });
  const following = inTime("links", Promise.all(urls.map((url) => deps.follow(url, signal))), signal);
  const linksDone = Promise.all([following, recordsDone]).then(([links, { matched, known }]) => {
    if (feeWaits) {
      const contest = contestFee(post, matched ?? [], links ?? []);
      if (contest) rules = rules.filter((r) => r.rule !== "fee");
      show(ruleStep(rules, m, contest));
    }
    show(links ? linkStep(links, matched ?? [], known, m) : failedStep("links", m));
    return links;
  });
  const searchDone = recordsDone
    .then(({ matched, known }) => inTime("search", deps.search(redact(post), matched?.[0] ?? null, known, signal), signal))
    .then(async (search) => {
      const { matched } = await recordsDone;
      show(search ? searchStep(search, Boolean(matched?.length), m) : failedStep("search", m));
      return search;
    });
  const [{ matched, known }, links, search] = await Promise.all([recordsDone, linksDone, searchDone]);

  const report = makeReport({ rules, records: matched ?? [], links: links ?? [], search, finished: matched !== null && links !== null }, known, m);
  emit({ type: "report", report });

  const evidence = evidenceOf(report, steps, m);
  const limit = AbortSignal.timeout(deps.explainMs ?? EXPLAIN_MS);
  const text = await inTime("explanation", deps.explain(evidence, limit), limit);
  emit({ type: "explanation", text: text && explanationOk(text, evidence, m) ? text : m.check.explain[report.verdict] });
}
