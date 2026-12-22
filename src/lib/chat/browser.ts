// The one chat store of this browser tab, wired to the server routes.
import { createChatStore, type TurnResult } from "./session";

/** Longer than the server's own limits (4 s and 6 s), so it only ends a turn that is truly stuck. */
const REQUEST_MS = 20_000;

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_MS),
  });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

export const chatStore = createChatStore({
  sendTurn: (body) => post<TurnResult>("/api/chat/turn", body),
  saveProfile: async (facts) => {
    // Loaded only now, so opening the page doesn't wait for the Supabase client.
    const { ensureSession } = await import("@/lib/supabase/browser");
    await ensureSession();
    return (await post<{ id: string }>("/api/ingest-profile", { facts })).id;
  },
  storage: () => {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  },
});
