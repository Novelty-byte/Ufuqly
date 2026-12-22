import "server-only";
import { z } from "zod";

// Server variables, checked once on first use. An error names the missing variables, never their values.
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  /** Asked when the main model is late or fails: it has its own queue and quota. */
  GEMINI_BACKUP_MODEL: z.string().optional().transform((v) => v?.trim() || "gemini-3.5-flash-lite"),
  /** The backup request's own key. Quota is counted per Google project, so it should come from a second one. */
  GEMINI_BACKUP_API_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
  /** The scam check's web search. Without it that one step says it didn't finish. */
  TAVILY_API_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
  SERVER_RECORDS_KEY: z.string().min(32),
});
export type ServerEnv = z.infer<typeof schema>;

let env: ServerEnv | undefined;
export function serverEnv(): ServerEnv {
  if (env) return env;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Missing or invalid server variables: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  env = parsed.data;
  return env;
}
