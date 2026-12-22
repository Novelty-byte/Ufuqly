// A whole check with made-up web answers: nothing here calls Gemini or opens a link.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CheckRecord } from "@/core/check/match";
import type { RawSearch } from "@/core/check/prompts";
import { explanationOk, type CheckEvent, type Report, type Step } from "@/core/check/report";
import type { SearchFinding } from "@/core/check/verdict";
import { messages } from "@/messages/en";
import { keepGrounded } from "./gemini";
import { runCheck, type CheckDeps } from "./run";

const t = messages.check;
const SH: CheckRecord = { id: "sh", kind: "scholarship", name: "Stipendium Hungaricum Scholarship", provider: "Tempus Public Foundation", url: "https://stipendiumhungaricum.hu/apply/", lastChecked: "2026-12-10" };
const clean: SearchFinding = { official: { url: SH.url, title: "Stipendium Hungaricum" }, warnings: [], suggestions: "<b>chips</b>" };
const never = () => new Promise<never>(() => {});

beforeAll(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

async function check(post: string, over: Partial<CheckDeps> = {}) {
  const events: CheckEvent[] = [];
  const deps: CheckDeps = {
    records: async () => [SH],
    follow: async (url) => ({ url, status: "opened", finalUrl: url, hops: 0 }),
    search: async () => clean,
    explain: async () => "The evidence points one way.",
    ...over,
  };
  await runCheck(post, deps, (e) => events.push(e));
  const steps = Object.fromEntries(events.flatMap((e) => (e.type === "step" ? [[e.step.id, e.step]] : []))) as Record<Step["id"], Step>;
  const report = events.find((e) => e.type === "report")?.report as Report;
  return { events, steps, report, explanation: events.findLast((e) => e.type === "explanation")?.text };
}

describe("a whole check", () => {
  it("a real programme's post is never called a scam", async () => {
    const { report, steps, events } = await check("Stipendium Hungaricum is open to Pakistani students. Apply at https://stipendiumhungaricum.hu");
    expect(report).toMatchObject({ verdict: "verified", signs: [], official: { url: SH.url }, finished: true });
    expect(events.map((e) => e.type)).toEqual(["step", "step", "step", "step", "report", "explanation"]);
    expect(steps.links.lines[0].text).toBe(t.lines.linkRecord("stipendiumhungaricum.hu"));
  });

  it("a broken rule stays Likely scam when the web says all is fine", async () => {
    const { report } = await check("Stipendium Hungaricum: pay the processing fee of Rs 5,000. https://stipendiumhungaricum.hu");
    expect(report.verdict).toBe("scam");
    expect(report.official?.url).toBe(SH.url);
  });

  it("shows where a short link really ends", async () => {
    const { report, steps } = await check("Stipendium Hungaricum form: https://bit.ly/sh-form", { follow: async (url) => ({ url, status: "opened", finalUrl: "https://free-visa.example/form", hops: 1 }) });
    expect(report.verdict).toBe("scam");
    expect(steps.links).toMatchObject({ state: "bad", lines: [{ text: t.lines.linkMoved("bit.ly", t.lines.linkOff("free-visa.example")) }] });
    expect(report.signs.map((s) => s.text)).toContain(t.signs.offsite("free-visa.example"));
  });

  it("says a private address was refused", async () => {
    const { report, steps } = await check("Apply at http://192.168.1.10/scholarship", { follow: async (url) => ({ url, status: "private", finalUrl: url, hops: 0 }) });
    expect(steps.links.lines[0].text).toBe(t.lines.linkPrivate);
    expect(report.verdict).toBe("unconfirmed");
  });

  it("sends no phone number, CNIC or email to the search", async () => {
    const search = vi.fn(async () => clean);
    await check("I am Ali, 42101-1234567-1, ali@gmail.com. Is this real? Call 0300-1234567", { search });
    const [sent] = search.mock.calls[0] as unknown as [string];
    expect(sent).toBe("I am Ali, [number], [email]. Is this real? Call [number]");
  });
});

describe("when the web is slow or down", () => {
  const post = "Fully funded scholarships in Mars. Details: https://pu.edu.pk/x";

  it("gives the rules' answer after the limit, marked as not finished", async () => {
    const { report, steps, explanation } = await check(post, { records: never, follow: never, search: never, explain: never, webMs: 30, explainMs: 30 });
    expect([steps.records.state, steps.links.state, steps.search.state]).toEqual(["failed", "failed", "failed"]);
    expect(report).toMatchObject({ verdict: "unconfirmed", finished: false });
    expect(explanation).toBe(t.explain.unconfirmed);
    expect((await check(`${post} Processing fee Rs 500`, { records: never, follow: never, search: never, explain: never, webMs: 30, explainMs: 30 })).report.verdict).toBe("scam");
  });

  it("a search that fails leaves the other checks standing", async () => {
    const fails = async () => Promise.reject(Object.assign(new Error("quota"), { status: 429 }));
    const { report, steps } = await check("Stipendium Hungaricum: https://stipendiumhungaricum.hu", { search: fails });
    expect(steps.search.state).toBe("failed");
    expect(report).toMatchObject({ verdict: "verified", finished: false });
    // "No warning signs found" needs the search
    expect((await check(post, { search: fails })).report.verdict).toBe("unconfirmed");
    expect((await check(post)).report.verdict).toBe("no_signs");
  });
});

describe("the explanation", () => {
  const evidence = ["Likely scam. Don't pay, and don't send your documents.", "It asks for money: “Processing fee Rs 45,000”", "It names Stipendium Hungaricum Scholarship. Its official site in our records is stipendiumhungaricum.hu."];

  it("may repeat the evidence and tell the student not to pay", () => {
    expect(explanationOk("The post asks you to pay a processing fee of Rs 45,000. Don't pay anyone. Look for Stipendium Hungaricum on its official site.", evidence)).toBe(true);
  });

  it.each([
    ["a new amount", "The post asks for Rs 90,000."],
    ["a new link", "Check hec-scholarships.com first."],
    ["a new name", "This agent also works for Chevening."],
    ["a new date", "Wait until 15 January 2027."],
    ["safe", "This programme is safe."],
    ["genuine", "The scholarship looks genuine."],
    ["paying", "You should pay the fee now."],
    ["sending documents", "Send your documents to the official site."],
    ["a question", "Did you pay already?"],
  ])("fails for %s", (_, text) => {
    expect(explanationOk(text, evidence)).toBe(false);
  });

  it("falls back to our own words when Gemini's fail", async () => {
    const { explanation } = await check("Processing fee Rs 500", { explain: async () => "This is a genuine offer from Oxford." });
    expect(explanation).toBe(t.explain.scam);
  });

  it("our own words pass the same check", () => {
    for (const [verdict, text] of Object.entries(t.explain)) expect(explanationOk(text, [Object.values(t.verdicts[verdict as keyof typeof t.verdicts]).join(". ")]), verdict).toBe(true);
  });
});

describe("what is kept of a search", () => {
  const known = new Set(["stipendiumhungaricum.hu"]);
  const raw: RawSearch = {
    programme: "Stipendium Hungaricum",
    provider: "Tempus",
    official_page: { url: "https://stipendiumhungaricum.hu/", title: "Stipendium Hungaricum" },
    scam_warnings: [
      { claim: "HEC warns of fake agents, see https://evil.example or call 0300 1234567", source_url: "https://www.hec.gov.pk/alert" },
      { claim: "Made up by the model", source_url: "https://never-returned.example/x" },
      { claim: "No link", source_url: "" },
    ],
  };
  const response = (domains: string[]) => ({ candidates: [{ groundingMetadata: { groundingChunks: domains.map((title) => ({ web: { title, uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc" } })), searchEntryPoint: { renderedContent: "<div></div>" } } }] });

  it("only warnings with a source the search returned, without links or numbers", () => {
    const kept = keepGrounded(raw, response(["hec.gov.pk", "stipendiumhungaricum.hu"]), known);
    expect(kept.warnings).toEqual([{ claim: "HEC warns of fake agents, see or call [number]", url: "https://www.hec.gov.pk/alert" }]);
    expect(kept.official?.url).toBe("https://stipendiumhungaricum.hu/");
  });

  it("an official page only on an official domain", () => {
    const agent = { ...raw, official_page: { url: "https://best-agent.com/hungary", title: "Official" } };
    expect(keepGrounded(agent, response(["best-agent.com"]), known).official).toBeNull();
  });

  it("nothing at all when the answer came from memory", () => {
    expect(() => keepGrounded(raw, response([]), known)).toThrow("grounded");
  });
});

describe("the WhatsApp warning", () => {
  it("has the signs and the official link, and none of the post's own links or numbers", async () => {
    const { report } = await check("Stipendium Hungaricum! Processing fee Rs 5,000 by JazzCash to 0300-1234567. Form: https://bit.ly/sh-form", { follow: async (url) => ({ url, status: "opened", finalUrl: "https://free-visa.example/form", hops: 1 }) });
    const text = report.warning;
    expect(text).toContain("likely scam");
    expect(text).toContain("Processing fee Rs 5,000");
    expect(text).toContain(t.signs.shareOffsite);
    expect(text).toContain(`Official page: ${SH.url}`);
    expect(text).not.toMatch(/bit\.ly|free-visa|0300|1234567/);
    expect((await check("Stipendium Hungaricum: https://stipendiumhungaricum.hu")).report.warning).toBeNull();
  });
});
