// Sends one email through Brevo (POST /v3/smtp/email).
export type EmailEnv = { apiKey: string; from: { email: string; name: string } };

export async function sendEmail({ apiKey, from }: EmailEnv, email: { to: string; subject: string; html: string }, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher("https://api.brevo.com/v3/smtp/email", {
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
