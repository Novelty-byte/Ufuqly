// The two languages of the student pages. The choice is a cookie, which next.config.ts turns into the
// [lang] part of the route; the address the student sees never changes. Admin pages are always English.
export const LANGS = ["en", "ur"] as const;
export type Lang = (typeof LANGS)[number];

/** Each language's name is the same in both. */
export const LANG_NAMES: Record<Lang, string> = { en: "English", ur: "Roman Urdu" };

export const LANG_COOKIE = "lang";
export const isLang = (value: unknown): value is Lang => (LANGS as readonly unknown[]).includes(value);
export const toLang = (value: unknown): Lang => (isLang(value) ? value : "en");

/** For the <html lang> attribute: "ur" alone would mean Urdu script. */
export const HTML_LANG: Record<Lang, string> = { en: "en", ur: "ur-Latn" };
