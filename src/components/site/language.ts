// Changing the language: the cookie picks the other build of the page, so the page is loaded again. The chat
// is kept in the tab, so nothing is lost.
import { saveLanguage } from "@/lib/lang/actions";
import { LANG_COOKIE, type Lang } from "@/messages/lang";

const REOPEN = "ufuqly-chat-reopen";

export const rememberLanguage = (lang: Lang) => {
  document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
};

/** `reopenChat`: the choice was made in the chat window, which should be open again after the load. */
export async function switchLanguage(lang: Lang, reopenChat = false): Promise<void> {
  rememberLanguage(lang);
  try {
    if (reopenChat) window.sessionStorage.setItem(REOPEN, "1");
  } catch {
    // Storage is blocked: the window stays closed after the load.
  }
  // The cookie is enough for the pages; a slow network must not hold up the switch.
  await Promise.race([saveLanguage(lang).catch(() => {}), new Promise((done) => setTimeout(done, 2500))]);
  window.location.reload();
}

/** True once, after a switch made in the chat window. */
export function takeReopen(): boolean {
  try {
    const reopen = window.sessionStorage.getItem(REOPEN) === "1";
    window.sessionStorage.removeItem(REOPEN);
    return reopen;
  } catch {
    return false;
  }
}
