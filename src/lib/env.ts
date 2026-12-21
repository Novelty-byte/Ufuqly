import "server-only";
import { z } from "zod";

// Server variables, checked once on first use. An error names the missing variables, never their values.
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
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
