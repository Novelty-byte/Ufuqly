// Both languages at once, for the server only: the browser loads one, through client/.
import { messages as en, type Messages } from "./en";
import type { Lang } from "./lang";
import { messages as ur } from "./ur-roman";

export const messagesFor = (lang: Lang): Messages => (lang === "ur" ? ur : en);
