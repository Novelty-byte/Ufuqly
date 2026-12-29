// Brevo is never called: a fake fetch stands in for it. The run itself, against real rows, is in e2e/us.spec.ts.
import { describe, expect, it } from "vitest";
import { sendEmail } from "@/lib/email";
import { confirmToken, cronAllowed, readConfirmToken, readStopToken, stopToken } from "./run";

describe("the cron route's secret", () => {
  it("lets in only the exact bearer token", () => {
    expect(cronAllowed("Bearer s3cret", "s3cret")).toBe(true);
    for (const wrong of [null, "", "s3cret", "Bearer ", "Bearer wrong", "bearer s3cret", "Bearer s3cret2"]) expect(cronAllowed(wrong, "s3cret"), String(wrong)).toBe(false);
  });
  it("lets nobody in when no secret is set", () => {
    for (const secret of [undefined, "", "  "]) for (const sent of ["Bearer undefined", "Bearer ", "Bearer   ", null]) expect(cronAllowed(sent, secret)).toBe(false);
  });
});

describe("the stop link", () => {
  const student = "7b0c2f5e-1111-4222-8333-444455556666";
  it("opens only with the server's signature for that student", () => {
    const token = stopToken(student, "key");
    expect(readStopToken(token, "key")).toBe(student);
    expect(readStopToken(token, "other key")).toBeNull();
    expect(readStopToken(token.replace("7b0c", "7b0d"), "key")).toBeNull();
    for (const bad of ["", student, `${student}.`, `${student}.${"0".repeat(64)}`]) expect(readStopToken(bad, "key")).toBeNull();
  });
});

describe("the link that proves an address", () => {
  const student = "7b0c2f5e-1111-4222-8333-444455556666";
  const token = confirmToken(student, "hina.k+a@example.org", "2027-01-05", "key");
  it("opens until its last day, for that student and that address only", () => {
    for (const today of ["2027-01-02", "2027-01-05"]) expect(readConfirmToken(token, "key", today), today).toEqual({ student, email: "hina.k+a@example.org" });
    expect(readConfirmToken(token, "key", "2027-01-06")).toBeNull();
    expect(readConfirmToken(token, "other key", "2027-01-02")).toBeNull();
    const [, until, address, signature] = token.split(".");
    const other = Buffer.from("someone@example.org").toString("base64url");
    for (const bad of [`${student.replace("7b0c", "7b0d")}.${until}.${address}.${signature}`, `${student}.2028-01-05.${address}.${signature}`, `${student}.${until}.${other}.${signature}`, stopToken(student, "key"), "", student])
      expect(readConfirmToken(bad, "key", "2027-01-02"), bad).toBeNull();
  });
});

describe("Brevo", () => {
  const env = { apiKey: "test-key", from: { email: "from@example.org", name: "Ufuqly" } };
  const email = { to: "student@example.org", subject: "7 days left", html: "<p>Hi</p>" };

  it("gets one email with our sender, the address and the text", async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    await sendEmail(env, email, (async (url: string, init: RequestInit) => ((sent = { url, init }), new Response('{"messageId":"1"}', { status: 201 }))) as unknown as typeof fetch);
    expect(sent?.url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((sent?.init.headers as Record<string, string>)["api-key"]).toBe("test-key");
    expect(JSON.parse(sent?.init.body as string)).toEqual({ sender: env.from, to: [{ email: email.to }], subject: email.subject, htmlContent: email.html });
  });

  it("a refusal throws its code, never the address or the key", async () => {
    const refuse = (async () => new Response(JSON.stringify({ code: "invalid_parameter", message: `bad ${email.to}` }), { status: 400 })) as unknown as typeof fetch;
    const error = await sendEmail(env, email, refuse).catch((e: Error) => e.message);
    expect(error).toBe("brevo 400 invalid_parameter");
  });
});
