import "server-only";
import { GoogleGenAI } from "@google/genai";
import { serverEnv } from "./env";

let clients: { main: GoogleGenAI; backup: GoogleGenAI } | undefined;

/**
 * One pair per server instance; without a backup key both use the main one. No retries: the chat has a
 * time limit and a fallback for every call.
 */
export function geminiClients() {
  const make = (apiKey: string) => new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
  if (!clients) {
    const env = serverEnv();
    const main = make(env.GEMINI_API_KEY);
    clients = { main, backup: env.GEMINI_BACKUP_API_KEY ? make(env.GEMINI_BACKUP_API_KEY) : main };
  }
  return clients;
}
