// A pasted post, cleaned for the checks (UFUQLY_BUILD_NOTES.md section 1, "Scam check"), and the copy of it
// that may be sent to Gemini: no phone numbers, CNIC numbers or email addresses.
import { URL_IN_TEXT } from "./links";

/** The longest post the check takes. */
export const POST_MAX = 4000;

const EASTERN_DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g;

/** Styled letters ("𝐟𝐞𝐞"), Urdu digits, invisible characters and WhatsApp's asterisks would hide words from the rules. */
export function cleanPost(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad*]/g, "")
    .replace(EASTERN_DIGITS, (d) => String(d.charCodeAt(0) & 0xf))
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .trim()
    .slice(0, POST_MAX);
}

/** A Pakistani mobile number, however it is spaced: 0300-1234567, +92 300 1234567, 923001234567. */
export const MOBILE = /(?<!\d)(?:\+?92|0092|0)[\s().-]*3\d(?:[\s().-]*\d){8}(?!\d)/g;
export const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const CNIC = /(?<!\d)\d{5}[\s-]?\d{7}[\s-]?\d(?!\d)/g;
const OTHER_PHONE = /\+\d(?:[\s().-]*\d){8,14}(?!\d)|(?<!\d)\(?0\d{2,4}\)?[\s.-]+\d(?:[\s.-]?\d){5,8}(?!\d)/g;
/** Any other long run of digits: an account number, or a phone number inside a link. */
const LONG_DIGITS = /\d{10,}/g;

/** Everything sent to Gemini or a search goes through here first. Links lose their query, where an email or a name can hide. */
export function redact(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(URL_IN_TEXT, (url) => url.replace(/[?#].*$/, ""))
    .replace(CNIC, "[number]")
    .replace(MOBILE, "[number]")
    .replace(OTHER_PHONE, "[number]")
    .replace(LONG_DIGITS, "[number]");
}
