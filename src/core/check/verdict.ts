// Step 3 of the scam check: the verdict. Code decides it, never Gemini, and it is never "safe".
import { domainOf, hostOf, isOfficial } from "./links";
import type { CheckRecord } from "./match";
import type { RuleHit } from "./rules";

export const VERDICTS = ["scam", "careful", "verified", "no_signs", "unconfirmed"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** Where a link ends. `private` means it was refused: it points inside a network, not at the web. */
export type LinkCheck = { url: string; status: "opened" | "private" | "failed"; finalUrl: string; hops: number };
export type SearchFinding = {
  /** Only a page on an official domain. Null when the post names one of our records: that has the official page. */
  official: { url: string; title: string } | null;
  /** Only claims whose source the search really returned. */
  warnings: { claim: string; url: string }[];
  /** False when the post names no programme or provider, so there was nothing to search for. */
  named: boolean;
};

export type Findings = {
  rules: RuleHit[];
  records: CheckRecord[];
  links: LinkCheck[];
  /** Null when the search didn't finish. */
  search: SearchFinding | null;
  /** False when the links or the records couldn't be checked in time. */
  finished: boolean;
};

/** The record whose official domain the post's links end on, if every link ends on an official domain. */
export function recordOfLinks({ records, links }: Pick<Findings, "records" | "links">, known: ReadonlySet<string>): CheckRecord | null {
  if (links.length === 0 || !links.every((l) => l.status === "opened" && isOfficial(hostOf(l.finalUrl), known))) return null;
  return records.find((r) => links.some((l) => domainOf(hostOf(l.finalUrl)) === domainOf(hostOf(r.url)))) ?? null;
}

export function decide(findings: Findings, known: ReadonlySet<string>): Verdict {
  const { rules, links, search, finished } = findings;
  if (rules.length > 0) return "scam";
  if (search && search.warnings.length > 0) return "careful";
  if (finished && recordOfLinks(findings, known)) return "verified";
  // An official page elsewhere says nothing about a post whose own link goes somewhere else.
  const linksOfficial = links.every((l) => l.status === "opened" && isOfficial(hostOf(l.finalUrl), known));
  if (finished && search && (search.official || findings.records.length > 0) && linksOfficial) return "no_signs";
  return "unconfirmed";
}
