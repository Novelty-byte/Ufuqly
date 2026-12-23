import { messages } from "@/messages/en";
// Replays the recorded live call 1 outputs (scripts/chat/record-call1.mts) through the turn engine.
import { describe, expect, it } from "vitest";
import { runTurn, type Call1Result } from "../turn";
import { CHAT_CASES, caseState, checkCase } from "./chat-cases";
import recorded from "./call1-recorded.json";
import { RECORDED_TODAY } from "./recorded";

// Board names as the app lists them (no result dates: the cases run without board history).
const boards = ["FBISE", "BIEK Karachi", "BISE Lahore", "AKU-EB (Aga Khan)", "CAIE (Cambridge)", "Pearson Edexcel"].map((name) => ({ name, region: "" }));

describe("chat cases (recorded call 1)", () => {
  it("has at least 40 cases, each recorded", () => {
    expect(CHAT_CASES.length).toBeGreaterThanOrEqual(40);
    expect(CHAT_CASES.filter((c) => c.id.startsWith("ur-")).length).toBeGreaterThanOrEqual(25);
    expect(CHAT_CASES.filter((c) => !(c.id in recorded)).map((c) => c.id)).toEqual([]);
  });

  it.each(CHAT_CASES.map((c) => [c.id, c] as const))("%s", async (_id, c) => {
    const output = (recorded as Record<string, Call1Result>)[c.id];
    const r = await runTurn(caseState(c), { type: "text", text: c.message }, {
      readMessage: async () => output,
      writeReply: async () => {
        throw new Error("template reply");
      },
      lookupRecords: async () => [],
      getHistory: async () => {
        throw new Error("no history in the cases");
      },
    }, { boards, today: RECORDED_TODAY, messages });
    expect(checkCase(c, r)).toEqual([]);
  });
});
