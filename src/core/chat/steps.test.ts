import { describe, expect, it } from "vitest";
import { messages as en } from "@/messages/en";
import { messages as ur } from "@/messages/ur-roman";
import { MODULES, stepOf } from "./steps";

describe("the chat's steps", () => {
  it("counts from the first question to the summary, and not beside a plan", () => {
    expect(["intro", "birthYear", "board", "marks", "countries", "sat", "summary", "plan"].map(stepOf)).toEqual([0, 1, 2, 3, 4, 5, 6, 0]);
  });
  it("has a name for every step in both languages", () => {
    for (const m of [en, ur]) expect(m.chat.window.steps).toHaveLength(MODULES.length);
  });
});
