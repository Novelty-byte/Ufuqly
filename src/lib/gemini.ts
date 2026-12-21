import "server-only";
import { GoogleGenAI } from "@google/genai";
import { serverEnv } from "./env";

let client: GoogleGenAI | undefined;

/** One client per server instance. No retries: the chat has a time limit and a fallback for every call. */
export function geminiClient(): GoogleGenAI {
  client ??= new GoogleGenAI({ apiKey: serverEnv().GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
  return client;
}
