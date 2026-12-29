// Sends one email through Brevo (POST /v3/smtp/email).
import { z } from "zod";

export type EmailEnv = { apiKey: string; from: { email: string; name: string }; /** The browser tests' stand-in for Brevo. */ api?: string };

const schema = z.object({
  BREVO_API_KEY: z.string().trim().min(1),
  EMAIL_FROM_ADDRESS: z.string().trim().pipe(z.email()),
  EMAIL_FROM_NAME: z.string().optional().transform((v) => v?.trim() || "Ufuqly"),
  BREVO_API_URL: z.string().optional().transform((v) => v?.trim() || undefined),
  // On Vercel the site's own address, whatever NEXT_PUBLIC_SITE_URL says.
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().trim().optional(),
});

/** The sender, and the site's address for the links in the emails. An error names the missing variables, never their values. */
export function mailSettings(): { env: EmailEnv; site: string } {
  const { data, error } = schema.safeParse(process.env);
  const site = data?.VERCEL_PROJECT_PRODUCTION_URL ? `https://${data.VERCEL_PROJECT_PRODUCTION_URL}` : data?.NEXT_PUBLIC_SITE_URL;
  if (!data || !site) throw new Error(`missing or invalid variables: ${error?.issues.map((i) => i.path.join(".")).join(", ") ?? "NEXT_PUBLIC_SITE_URL"}`);
  return { env: { apiKey: data.BREVO_API_KEY, from: { email: data.EMAIL_FROM_ADDRESS, name: data.EMAIL_FROM_NAME }, api: data.BREVO_API_URL }, site: site.replace(/\/+$/, "") };
}

export async function sendEmail({ apiKey, from, api = "https://api.brevo.com" }: EmailEnv, email: { to: string; subject: string; html: string }, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`${api}/v3/smtp/email`, {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: from, to: [{ email: email.to }], subject: email.subject, htmlContent: email.html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return;
  // Brevo's message can repeat the address, so only its code goes in the log.
  const { code } = (await response.json().catch(() => ({}))) as { code?: string };
  throw new Error(`brevo ${response.status} ${code ?? ""}`);
}
