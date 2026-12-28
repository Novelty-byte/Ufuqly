// The one chat store of this browser tab, wired to the server routes.
import { browserLanguage } from "@/messages/client/context";
import { createChatStore, type TurnResult } from "./session";

/** Longer than the server's own limits (8 s and 6 s), so it only ends a turn that is truly stuck. */
const REQUEST_MS = 20_000;

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_MS),
  });
  if (!response.ok) throw Object.assign(new Error(`${url}: ${response.status}`), { status: response.status });
  return (await response.json()) as T;
}

export const chatStore = createChatStore({
  language: browserLanguage,
  sendTurn: (body) => post<TurnResult>("/api/chat/turn", { ...body, lang: browserLanguage().lang }),
  savePlan: async (facts) => {
    // Loaded only now, so opening the page doesn't wait for the Supabase client.
    const { ensureSession } = await import("@/lib/supabase/browser");
    await ensureSession();
    await post("/api/ingest-profile", { facts, lang: browserLanguage().lang });
    return (await post<{ id: string }>("/api/build-plan", {})).id;
  },
  storage: () => {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  },
});
