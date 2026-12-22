// The one exception to the fee rule (the user's decision, 23 Dec 2026): real contests such as the NSTC charge an
// entry fee. It counts only when the contest, every amount and every link match one of our verified records, and
// the post gives no other way to pay or to get in touch: a scammer can copy a real post and add an account number.
import { domainOf, hostOf, linksIn, URL_IN_TEXT } from "./links";
import type { CheckRecord } from "./match";
import { feeSentences } from "./rules";
import { EMAIL } from "./text";
import type { LinkCheck } from "./verdict";

const CURRENCY: Record<string, string> = { rs: "PKR", pkr: "PKR", rupees: "PKR", "₨": "PKR", usd: "USD", us$: "USD", $: "USD", eur: "EUR", "€": "EUR", gbp: "GBP", "£": "GBP", cad: "CAD", aed: "AED", sar: "SAR" };
const AMOUNT = /(us\$|[$£€₨]|\b(?:rs|pkr|usd|eur|gbp|cad|aed|sar)\b\.?)\s?(\d[\d,]*)|(\d[\d,]*)(?:\/-)?\s?(rupees|rs|pkr|usd|eur|gbp|cad)\b/gi;

/** "Rs. 1,000" and "PKR 1000/-" are both PKR1000. `clear` is false when a number is left that could be another amount. */
function amountsIn(text: string): { amounts: string[]; clear: boolean } {
  const amounts: string[] = [];
  const rest = text.replace(AMOUNT, (_, before?: string, a?: string, b?: string, after?: string) => {
    amounts.push(`${CURRENCY[(before ?? after ?? "").toLowerCase().replace(/\.$/, "")]}${Number((a ?? b ?? "").replaceAll(",", ""))}`);
    return " ";
  });
  const others = [...rest.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replaceAll(",", "")));
  return { amounts, clear: others.every((n) => n < 100 || (n >= 2000 && n < 2100)) }; // days, classes, ages and years
}

const OTHER_WAY = /\b(?:iban|account|a\/c|inbox|dm|whats\s?app|telegram)\b/i;
/** Nine digits or more, however they are spaced: a phone, card or account number. A date or "2026-2027" has eight. */
const LONG_NUMBER = /\d(?:[\s().-]*\d){8,}/;

function hasOtherWay(post: string, domain: string): boolean {
  const emails = post.match(EMAIL) ?? [];
  const words = post.replace(URL_IN_TEXT, " ");
  return OTHER_WAY.test(words) || LONG_NUMBER.test(words) || emails.some((e) => domainOf(e.split("@")[1]) !== domain);
}

/**
 * The contest whose own entry fee the post asks for, or null when anything doesn't match. A link that is on the
 * contest's site but didn't open still matches: the NSTC's site can take longer than we wait.
 */
export function contestFee(post: string, records: readonly CheckRecord[], links: readonly LinkCheck[]): CheckRecord | null {
  const asked = feeSentences(post).map(amountsIn);
  const amounts = asked.flatMap((s) => s.amounts);
  if (amounts.length === 0 || links.length === 0 || links.length < linksIn(post).length || !asked.every((s) => s.clear)) return null;
  return (
    records.find((record) => {
      if (record.kind !== "competition" || !record.fee) return false;
      const ours = amountsIn(record.fee).amounts;
      const domain = domainOf(hostOf(record.url));
      return amounts.every((a) => ours.includes(a)) && links.every((l) => l.status !== "private" && domainOf(hostOf(l.finalUrl)) === domain) && !hasOtherWay(post, domain);
    }) ?? null
  );
}
