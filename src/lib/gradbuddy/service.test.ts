// GradBuddy is never called here: a fake fetch gives back its recorded answers.
import { beforeEach, describe, expect, it, vi } from "vitest";
import amherst from "@/core/gradbuddy/recorded/college-164465.json";
import years from "@/core/gradbuddy/recorded/plan-years.json";
import { planRequest } from "@/core/gradbuddy";
import { answerKey, collegeCost, gradbuddyEnv, type CostDeps, type CostQuery, type CostStore } from "./service";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const HOUR = 3_600_000;
const query: CostQuery = { unitid: "164465", fields: ["medicine"], campusJob: false };

let lists: Map<string, { etag: string | null; body: unknown; at: number }>;
let answers: Map<string, { body: unknown; at: number }>;
let calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> | null }[];
let now: number;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const college = () => json(amherst, 200, { etag: '"v1"' });

/** Answers the college lookup and the plan call; each may be replaced. */
function deps(plan: () => Response = () => json(years), lookup: (headers: Record<string, string>) => Response = college): CostDeps {
  const store: CostStore = {
    list: async (path) => lists.get(path) ?? null,
    saveList: async (path, etag, body) => void lists.set(path, { etag, body: JSON.parse(JSON.stringify(body)), at: now }),
    answer: async (key) => answers.get(key) ?? null,
    saveAnswer: async (_unitid, key, body) => void answers.set(key, { body: JSON.parse(JSON.stringify(body)), at: now }),
  };
  const fetch = (async (url: URL | string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url: String(url), headers, body: init.body ? JSON.parse(init.body as string) : null });
    return init.method === "POST" ? plan() : lookup(headers);
  }) as typeof globalThis.fetch;
  return { store, env: gradbuddyEnv({}), fetch, now, wait: async () => {} };
}
const planCalls = () => calls.filter((c) => c.body);
const lookups = () => calls.filter((c) => !c.body);

beforeEach(() => {
  lists = new Map();
  answers = new Map();
  calls = [];
  now = NOW;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the partner id", () => {
  const body = (source: Record<string, string | undefined>) =>
    planRequest({ unitid: "164465", major: "Economics", collegeState: "MA", campusJob: false, partner: gradbuddyEnv(source).partner });
  it.each([["missing", {}], ["empty", { GRADBUDDY_PARTNER_ID: "" }], ["blank", { GRADBUDDY_PARTNER_ID: "  \t" }]])("%s: the request has no partner key", (_, source) => {
    expect(body(source)).not.toHaveProperty("partner");
  });
  it("set: the request has it", () => {
    expect(body({ GRADBUDDY_PARTNER_ID: " ufuqly " })).toHaveProperty("partner", "ufuqly");
  });
});

describe("one college's cost", () => {
  it("looks up the college, sends a major from its list, and says who is calling", async () => {
    const cost = await collegeCost(query, deps());
    expect(cost).toMatchObject({ college: "Amherst College", major: { name: "Biology, General", matched: true }, gap: { total: 427450 } });
    expect(calls.map((c) => c.url)).toEqual(["https://plan.gradbuddy.io/v1/colleges/164465", "https://plan.gradbuddy.io/v1/plan"]);
    expect(calls.every((c) => c.headers["user-agent"].startsWith("Ufuqly/"))).toBe(true);
    expect(planCalls()[0].body).toMatchObject({ person: { college: "164465", major: "Biology, General", state: "CA" } });
  });

  it("asks GradBuddy once a week per student, college and button", async () => {
    await collegeCost(query, deps());
    now += 6 * 24 * HOUR;
    expect(await collegeCost(query, deps())).toMatchObject({ gap: { total: 427450 } });
    expect(planCalls()).toHaveLength(1);
    await collegeCost({ ...query, campusJob: true }, deps());
    expect(planCalls()).toHaveLength(2);
    now += 2 * 24 * HOUR;
    await collegeCost(query, deps());
    expect(planCalls()).toHaveLength(3);
  });

  it("different fields, colleges and buttons never share an answer", () => {
    const keys = [query, { ...query, unitid: "121345" }, { ...query, fields: ["law"] as const }, { ...query, campusJob: true }].map((q) => answerKey(q));
    expect(new Set([...keys, answerKey(query, "ufuqly")]).size).toBe(5);
  });

  it("keeps the college's list for a day, then asks with its ETag, and a 304 renews it", async () => {
    await collegeCost(query, deps());
    now += 23 * HOUR;
    await collegeCost({ ...query, campusJob: true }, deps());
    expect(lookups()).toHaveLength(1);
    now += 2 * HOUR;
    const unchanged = () => new Response(null, { status: 304 });
    expect(await collegeCost({ ...query, fields: ["law"] }, deps(undefined, unchanged))).toMatchObject({ major: { matched: true } });
    expect(lookups()[1].headers["if-none-match"]).toBe('"v1"');
    now += 23 * HOUR;
    await collegeCost({ ...query, fields: ["economics"] }, deps(undefined, unchanged));
    expect(lookups()).toHaveLength(2);
  });

  it("uses the old list when the lookup fails", async () => {
    await collegeCost(query, deps());
    now += 48 * HOUR;
    expect(await collegeCost({ ...query, fields: ["law"] }, deps(undefined, () => json({}, 503)))).not.toBeNull();
    expect(await collegeCost({ ...query, unitid: "999999" }, deps(undefined, () => json({}, 400)))).toBeNull();
  });
});

describe("when GradBuddy can't answer", () => {
  it("a busy service gets one more try after Retry-After", async () => {
    for (const busy of [json({ error: "x" }, 429, { "retry-after": "2" }), json({ error: "x", reason: "overloaded" }, 503, { "retry-after": "1" })]) {
      calls = [];
      answers.clear();
      const replies = [busy, json(years)];
      expect(await collegeCost(query, deps(() => replies.shift() as Response))).not.toBeNull();
      expect(planCalls()).toHaveLength(2);
    }
  });

  it.each([
    ["a solver timeout", 503, { reason: "solver_timeout" }, "1"],
    ["too many timeouts", 429, { reason: "too_many_timeouts" }, "1"],
    ["a long wait", 429, {}, "600"],
    ["a refused field", 400, { field: "major" }, ""],
    ["a solver bug", 500, { reason: "solver_failed" }, ""],
  ])("%s isn't tried again, and there is no card", async (_, status, body, after) => {
    expect(await collegeCost(query, deps(() => json(body, status, after ? { "retry-after": after } : {})))).toBeNull();
    expect(planCalls()).toHaveLength(1);
    expect(answers.size).toBe(0);
  });

  it("shows last week's answer when there is one", async () => {
    await collegeCost(query, deps());
    now += 30 * 24 * HOUR;
    expect(await collegeCost(query, deps(() => json({}, 503)))).toMatchObject({ gap: { total: 427450 } });
  });

  it("an answer in a shape we don't know is no card, not a broken one", async () => {
    expect(await collegeCost(query, deps(() => json({ explanation: {} })))).toBeNull();
  });
});
