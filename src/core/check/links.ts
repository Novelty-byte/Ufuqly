// Links in a post, and which domains count as official.
import { SOURCE_DOMAINS } from "./source-domains";

/** Most links a check follows. */
export const MAX_LINKS = 3;

const TLDS =
  "com|org|net|edu|gov|int|info|io|ai|app|co|ac|uk|pk|us|de|tr|cn|kr|jp|ca|au|sa|ae|eu|fr|nl|se|ch|it|es|hk|sg|my|nz|ie|be|at|dk|fi|no|hu|pl|cz|ru|in|qa|id|tw|bn|ro|" +
  "ly|gl|gy|gd|me|cc|tk|ml|ga|cf|gq|to|la|xyz|online|site|website|top|club|live|shop|store|link|click|icu|vip|pro|biz|gle|education|space|page|dev";
/** With or without http, a bare domain only with a known ending, so "Class 12.Apply" isn't a link. */
export const URL_IN_TEXT = new RegExp(String.raw`(?:https?:\/\/[^\s<>"']+|(?<![@\w.-])(?:www\.[^\s<>"']+|(?:[a-z0-9-]+\.)+(?:${TLDS})\b(?:[/?#][^\s<>"']*)?))`, "gi");

/** The post's links, in order, each once. */
export function linksIn(text: string): string[] {
  const links = [...text.matchAll(URL_IN_TEXT)].flatMap((m) => {
    const raw = m[0].replace(/[.,;:!?)\]}،۔]+$/u, "");
    const url = URL.parse(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url && url.hostname.includes(".") ? [url.href] : url?.hostname.startsWith("[") || url?.hostname === "localhost" ? [url.href] : [];
  });
  return [...new Set(links)];
}

export const hostOf = (url: string): string => (URL.parse(url)?.hostname ?? "").toLowerCase().replace(/\.$/, "").replace(/^www\./, "");

/** Link shorteners. t.co and lnkd.in aren't here: X and LinkedIn put them on every link, so they say nothing about a post. */
const SHORTENERS = new Set(
  "bit.ly bitly.com tinyurl.com goo.gl cutt.ly rb.gy is.gd v.gd ow.ly t.ly tiny.cc shorturl.at shorturl.asia shorter.me rebrand.ly buff.ly bl.ink s.id surl.li urlz.fr shrtco.de adf.ly clck.ru soo.gd n9.cl u.to tiny.one short.gy qr.ae tny.im tr.ee l.ead.me".split(" "),
);
export const isShortLink = (url: string): boolean => SHORTENERS.has(hostOf(url));

// Two-part endings such as ac.uk, gov.pk and com.pk.
const SECOND_LEVEL = new Set("ac co com edu go gob gov ne net or org sch".split(" "));

/** The domain someone registered: `admission.stanford.edu` is `stanford.edu`, `scholarship.hec.gov.pk` is `hec.gov.pk`. */
export function domainOf(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const tld = parts.at(-1) ?? "";
  const keep = tld.length === 2 && SECOND_LEVEL.has(parts.at(-2) ?? "") ? 3 : 2;
  return parts.slice(-keep).join(".");
}

/** Anyone can publish on these, so a page here is never official by its domain alone. */
const SHARED = new Set("facebook.com google.com forms.gle tally.so wpcomstaging.com wordpress.com blogspot.com wixsite.com weebly.com github.io vercel.app netlify.app notion.site medium.com linkedin.com instagram.com youtube.com x.com twitter.com t.me telegram.me whatsapp.com wa.me linktr.ee".split(" "));

/** The domains of our records plus the official sources, for `isOfficial`. */
export function officialDomains(recordUrls: readonly string[]): Set<string> {
  return new Set([...recordUrls.map(hostOf), ...SOURCE_DOMAINS].map(domainOf).filter((d) => !SHARED.has(d)));
}

/** `.gov.pk`, `.edu.pk`, or a domain we know. Anyone can't register the first two. */
export function isOfficial(host: string, known: ReadonlySet<string>): boolean {
  return /\.(?:gov|edu)\.pk$/i.test(host) || known.has(domainOf(host));
}
