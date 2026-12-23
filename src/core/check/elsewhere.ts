// A government programme's name isn't always its own: Pakistan and India both have a "Prime Minister laptop scheme".
// A page about another country's one says nothing about the post, so code drops it before Gemini reads it.
import { hostOf } from "./links";

// Neighbours, and countries whose public schemes share names with ours. Study destinations are left out: a warning
// about a DAAD or Chevening scam is about that programme wherever it is told.
const OTHERS: readonly { words: RegExp; host: RegExp }[] = [
  { words: /\b(?:india(?:n|ns)?|bharat|pib|press information bureau|yojana|narendra modi|pm modi|modi govt|modi government|aicte)\b/i, host: /\.in$|india/i },
  { words: /\bbangladesh(?:i|is)?\b/i, host: /\.bd$/i },
  { words: /\b(?:nepal|nepali|nepalese)\b/i, host: /\.np$/i },
  { words: /\bsri lankan?s?\b/i, host: /\.lk$/i },
  { words: /\bnigerian?s?\b/i, host: /\.ng$/i },
  { words: /\b(?:ghana|ghanaians?)\b/i, host: /\.gh$/i },
  { words: /\bkenyan?s?\b/i, host: /\.ke$/i },
];
const PAKISTAN = /\bpakistan/i;

type Told = { url: string; title: string; text: string };

/** Is this page about one of those countries, when neither it says Pakistan nor the post names that country? */
export function aboutElsewhere({ url, title, text }: Told, about: string): boolean {
  const host = hostOf(url);
  const told = `${title} ${text}`;
  if (PAKISTAN.test(told) || /\.pk$/i.test(host)) return false;
  const where = OTHERS.filter((o) => o.host.test(host) || o.words.test(told));
  return where.length > 0 && !where.some((o) => o.words.test(about));
}
