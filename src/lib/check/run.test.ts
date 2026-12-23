// A whole check with made-up web answers: nothing here calls Gemini or opens a link.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CheckRecord } from "@/core/check/match";
import type { Page, RawPages } from "@/core/check/prompts";
import { explanationOk, type CheckEvent, type Report, type Step } from "@/core/check/report";
import type { SearchFinding } from "@/core/check/verdict";
import { messages } from "@/messages/en";
import { explain, keepBacked, searchWeb, type Models } from "./gemini";
import { runCheck, type CheckDeps } from "./run";
import { tavilySearch } from "./tavily";

const t = messages.check;
const SH: CheckRecord = { id: "sh", kind: "scholarship", name: "Stipendium Hungaricum Scholarship", provider: "Tempus Public Foundation", url: "https://stipendiumhungaricum.hu/apply/", lastChecked: "2026-12-10" };
const clean: SearchFinding = { official: { url: SH.url, title: "Stipendium Hungaricum" }, warnings: [], named: true };
const NSTC: CheckRecord = { id: "nstc", kind: "competition", name: "NSTC (National Science Talent Contest): Physics", provider: "HEC and PIEAS", url: "https://stem.edu.pk/nptc/", lastChecked: "2026-12-10", fee: "PKR 1000" };
const never = () => new Promise<never>(() => {});

beforeAll(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

async function check(post: string, over: Partial<CheckDeps> = {}) {
  const events: CheckEvent[] = [];
  const deps: CheckDeps = {
    messages,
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

  it("a real contest's own fee isn't a warning sign, but any other sign still is", async () => {
    const post = "NSTC 2027 registration is open. The registration fee is Rs. 1,000. Register: https://stem.edu.pk/nstc";
    const records = async () => [NSTC];
    const real = await check(post, { records });
    expect(real.report).toMatchObject({ verdict: "verified", signs: [], warning: null });
    expect(real.steps.rules).toMatchObject({ state: "done", lines: [{ text: t.lines.contestFee(NSTC.name, "PKR 1000") }, { text: t.lines.noOtherSigns }] });
    expect(real.events.filter((e) => e.type === "step")).toHaveLength(4);

    const wallet = await check(`${post} Pay by JazzCash.`, { records });
    expect(wallet.report.verdict).toBe("scam");
    const copied = await check(post, { records, follow: async (url) => ({ url, status: "opened", finalUrl: "https://free-visa.example/", hops: 1 }) });
    expect(copied.report.verdict).toBe("scam");
    expect(copied.steps.rules.state).toBe("bad");
    // the contest's site is slow: not a scam, but nothing is confirmed
    expect((await check(post, { records, follow: async (url) => ({ url, status: "failed", finalUrl: url, hops: 0 }) })).report.verdict).toBe("unconfirmed");
    // the records and the link never came back: the rule stands
    expect((await check(post, { records, follow: never, webMs: 30 })).report.verdict).toBe("scam");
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
    const [sent, record] = search.mock.calls[0] as unknown as [string, CheckRecord | null];
    expect(record).toBeNull();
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
    expect(explanationOk("The post asks you to pay a processing fee of Rs 45,000. Don't pay anyone. Look for Stipendium Hungaricum on its official site.", evidence, messages)).toBe(true);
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
    expect(explanationOk(text, evidence, messages)).toBe(false);
  });

  it("asks the backup when the main model is slow or fails, and the first good answer wins", async () => {
    const model = (generateContent: () => Promise<{ text: string }>) => ({ ai: { models: { generateContent } }, model: "m" });
    const says = (explanation: string) => vi.fn(async () => ({ text: JSON.stringify({ explanation }) }));
    const never = () => new Promise<never>(() => {});
    const run = (main: () => Promise<{ text: string }>, backup: () => Promise<{ text: string }>) => explain([model(main), model(backup)] as unknown as Models, evidence, new AbortController().signal);

    const spare = says("backup");
    expect(await run(says("main"), spare)).toBe("main");
    expect(spare).not.toHaveBeenCalled();
    expect(await run(() => Promise.reject(new Error("429")), says("backup"))).toBe("backup");

    vi.useFakeTimers();
    try {
      const slow = run(never, says("backup"));
      await vi.advanceTimersByTimeAsync(2_000);
      expect(await slow).toBe("backup");
    } finally {
      vi.useRealTimers();
    }
  });

  it("may call it a scam only when that is the verdict", () => {
    const careful = ["Be careful. There are warnings about this on the web.", "Fake agents use this name"];
    for (const text of ["Official sources confirm this scheme is a scam.", "This post is a fraud.", "The offer is probably fake."]) {
      expect(explanationOk(text, careful, messages), text).toBe(false);
      expect(explanationOk(text.replace("Official sources", "The signs"), evidence, messages), text).toBe(true);
    }
    expect(explanationOk("Other sites warn about scams that use this name. Look for the same news on the official site.", careful, messages)).toBe(true);
  });

  it("falls back to our own words when Gemini's fail", async () => {
    const { explanation } = await check("Processing fee Rs 500", { explain: async () => "This is a genuine offer from Oxford." });
    expect(explanation).toBe(t.explain.scam);
  });

  it("our own words pass the same check", () => {
    for (const [verdict, text] of Object.entries(t.explain)) expect(explanationOk(text, [Object.values(t.verdicts[verdict as keyof typeof t.verdicts]).join(". ")], messages), verdict).toBe(true);
  });
});

describe("the web search", () => {
  const known = new Set(["stipendiumhungaricum.hu"]);
  const signal = new AbortController().signal;
  const PAGES: Page[] = [
    { url: "https://www.hec.gov.pk/alert", title: "Fraud alert", text: "Beware of fake agents who sell Stipendium Hungaricum places." },
    { url: "https://stipendiumhungaricum.hu/", title: "Stipendium Hungaricum", text: "Applications are open." },
    { url: "https://best-agent.com/hungary", title: "Official", text: "Apply through us." },
  ];
  const raw: RawPages = {
    official_page: 2,
    scam_warnings: [
      { page: 1, claim: "HEC warns of fake agents, see https://evil.example or call 0300 1234567" },
      { page: 1, claim: "The same page again" },
      { page: 3, claim: "Nothing on this page warns of anything" },
      { page: 9, claim: "Made up by the model" },
    ],
  };
  /** A Gemini that gives these answers in order, and what it was asked. */
  function gemini(...answers: unknown[]) {
    const asked: string[] = [];
    const generateContent = async ({ contents }: { contents: string }) => {
      asked.push(contents);
      return { text: JSON.stringify(answers.shift()) };
    };
    const model = { ai: { models: { generateContent } }, model: "m" };
    return { asked, models: [model, model] as unknown as Models };
  }

  it("keeps only warnings from a page the search returned that really warns, without links or numbers", () => {
    const kept = keepBacked(raw, PAGES, known);
    expect(kept.warnings).toEqual([{ claim: "HEC warns of fake agents, see or call [number]", url: "https://www.hec.gov.pk/alert" }]);
    expect(kept.official?.url).toBe("https://stipendiumhungaricum.hu/");
  });

  it("keeps an official page only on an official domain", () => {
    expect(keepBacked({ ...raw, official_page: 3 }, PAGES, known).official).toBeNull();
    expect(keepBacked({ ...raw, official_page: null }, PAGES, known).official).toBeNull();
  });

  it("searches only for the names, never the post", async () => {
    const { asked, models } = gemini({ programme: "Mars Scholarship", provider: "Mars University" }, raw);
    const find = vi.fn(async () => PAGES);
    await searchWeb(models, find, "Mars Scholarship by Mars University. I scored 88% and live in Multan.", null, known, signal);
    expect(find.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["Mars Scholarship, Mars University scam fraud fake warning", "Mars Scholarship, Mars University official website"]);
    expect(asked[1]).not.toContain("Multan");
  });

  it("uses our record's name when the post is about one, with one search instead of two", async () => {
    const { asked, models } = gemini(raw);
    const find = vi.fn(async () => PAGES);
    expect((await searchWeb(models, find, "the post", SH, known, signal)).official).toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
    expect(asked).toHaveLength(1);
  });

  it("drops warnings about another country's programme with the same name", async () => {
    const pib = { url: "https://www.pib.gov.in/fact", title: "PIB Fact Check", text: "The free laptop scheme message in the Prime Minister's name is fake." };
    const news = { url: "https://news.example/laptops", title: "Fake laptop scheme", text: "Indian students were warned about a fake PM laptop yojana." };
    const dawn = { url: "https://news.example/pk", title: "Fake laptop forms", text: "Students in Pakistan were warned about fake forms for the PM laptop scheme." };
    const names = { programme: "Prime Minister laptop scheme", provider: "" };
    const warn = (...pages: number[]) => ({ official_page: null, scam_warnings: pages.map((page) => ({ page, claim: "Fake forms are going around" })) });
    const search = (post: string, pages: Page[], answers: unknown[], record: CheckRecord | null = null) => searchWeb(gemini(...answers).models, async () => pages, post, record, known, signal);
    // the site's own name gives it away
    expect((await search("Prime Minister laptop scheme", [{ url: "https://www.careerindia.example/a", title: "Fake laptop scheme", text: "A fake message." }], [names])).warnings).toEqual([]);
    // all pages are about India: Gemini isn't even asked about them
    expect(await search("Prime Minister laptop scheme", [pib, news], [names])).toEqual({ official: null, warnings: [], named: true });
    // Pakistan's own warning stays, and it is page 1 now
    expect((await search("Prime Minister laptop scheme", [pib, news, dawn], [names, warn(1)])).warnings.map((w) => w.url)).toEqual([dawn.url]);
    // a neutral page, but the claim gives the country away
    const vague = { url: "https://facts.example/1", title: "Fake", text: "A laptop scheme message is fake." };
    expect((await search("Prime Minister laptop scheme", [vague], [names, { official_page: null, scam_warnings: [{ page: 1, claim: "India's government says it is fake" }] }])).warnings).toEqual([]);
    // the post itself is about India, or our record is a programme abroad: nothing is dropped
    expect((await search("India's Prime Minister laptop scheme", [news], [names, warn(1)])).warnings).toHaveLength(1);
    expect((await search("the post", [news], [warn(1)], { ...SH, country: "Hungary" })).warnings).toHaveLength(1);
  });

  it("searches for nothing when the post names nobody", async () => {
    const { models } = gemini({ programme: "", provider: "" });
    const find = vi.fn(async () => PAGES);
    expect(await searchWeb(models, find, "Free scholarships abroad", null, known, signal)).toEqual({ official: null, warnings: [], named: false });
    expect(find).not.toHaveBeenCalled();
    expect((await check("Free scholarships abroad", { search: async () => ({ official: null, warnings: [], named: false }) })).steps.search.lines[0].text).toBe(t.lines.searchNoName);
  });
});

describe("Tavily", () => {
  const signal = new AbortController().signal;
  const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

  it("asks for a basic search, and pays for the same one once a day", async () => {
    const fetcher = answer({ results: [{ url: "https://a.example/", title: "A", content: "text" }, { url: "javascript:alert(1)", title: "B", content: "" }] });
    const pages = await tavilySearch("tvly-test", "nstc one", signal, fetcher, 0);
    expect(pages).toEqual([{ url: "https://a.example/", title: "A", text: "text" }]);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.tavily.com/search");
    expect(init.headers).toMatchObject({ authorization: "Bearer tvly-test" });
    expect(JSON.parse(init.body as string)).toEqual({ query: "nstc one", search_depth: "basic", max_results: 6 });
    await tavilySearch("tvly-test", "nstc one", signal, fetcher, 1000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await tavilySearch("tvly-test", "nstc one", signal, fetcher, 25 * 60 * 60 * 1000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("fails without a key or without credits, so the step says it didn't finish", async () => {
    await expect(tavilySearch(undefined, "nstc two", signal, answer({}))).rejects.toMatchObject({ name: "TAVILY_API_KEY is not set" });
    await expect(tavilySearch("tvly-test", "nstc two", signal, answer({ detail: { error: "limit" } }, 432))).rejects.toMatchObject({ status: 432 });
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
