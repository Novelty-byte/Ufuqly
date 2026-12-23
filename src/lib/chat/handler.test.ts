import { messages } from "@/messages/en";
import { describe, expect, it } from "vitest";
import { parseChatRequest, sanitizeFacts } from "@/core/chat/request";
import type { TurnDeps } from "@/core/chat/turn";
import { handleTurn } from "./handler";

const boards = [{ name: "Test Board", region: "Federal" }];
const names = boards.map((b) => b.name);
const deps: TurnDeps = {
  readMessage: async () => ({ kind: "answer", facts: { board: "Test Board" }, asks_about: null, confidence: "high" }),
  writeReply: async () => ({ reply: "Noted, Test Board.", record_ids: [] }),
  lookupRecords: async () => [],
  getHistory: async () => [],
};
const opts = { boards, today: "2026-12-22", messages, withTrace: false };

describe("request checks", () => {
  it("rejects malformed requests", () => {
    expect(parseChatRequest({}, names)).toBeNull();
    expect(parseChatRequest({ input: { type: "text", text: "" } }, names)).toBeNull();
    expect(parseChatRequest({ input: { type: "text", text: "x".repeat(281) } }, names)).toBeNull();
    expect(parseChatRequest({ input: { type: "chip", question: "password", value: "x" } }, names)).toBeNull();
  });

  it("starts over when the stored state is broken, and drops stored facts that aren't valid", () => {
    expect(parseChatRequest({ state: { v: 9 }, input: { type: "text", text: "hi" } }, names)?.state.turns).toBe(0);
    const facts = sanitizeFacts(
      { board: "Hacked Board", marks: { basis: "part1", pct: 140, grades: null, unknown: false }, countries: ["GB", "TR"], sat: 1450, english: { test: "ielts", score: 12 }, extra: 1 },
      names,
    );
    expect(facts).toEqual({ countries: ["GB", "TR"], sat: 1450 });
  });
});

describe("handler", () => {
  it("returns 400 for a bad request and a turn for a good one, without the trace in production", async () => {
    expect((await handleTurn({ input: { type: "nope" } }, deps, opts)).status).toBe(400);
    const r = await handleTurn({ state: null, input: { type: "text", text: "test board" } }, deps, opts);
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    expect(r.body.message).toBe("Noted, Test Board.\n\nWhat year were you born?");
    expect(r.body.state.facts).toEqual({ board: "Test Board" });
    expect("trace" in r.body).toBe(false);
    expect(r.timing).toMatch(/^call1;dur=\d+;desc=ok, call2;dur=\d+;desc=ok$/);
  });
});
