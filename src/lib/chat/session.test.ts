import { messages } from "@/messages/en";
import { describe, expect, it, vi } from "vitest";
import { newChatState } from "@/core/chat/turn";
import { createChatStore, newSession, type ChatDeps, type TurnResult } from "./session";

const NEW_SESSION = newSession("en", messages);
const question = { id: "birthYear" as const, text: "What year were you born?", chips: [{ value: "2008", label: "2008" }], multi: false };
const turn: TurnResult = { state: { ...newChatState(), turns: 1 }, reply: "Got it.", question, records: [], complete: false };

function setup(over: Partial<ChatDeps> = {}) {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const deps: ChatDeps = { sendTurn: vi.fn(async () => turn), savePlan: vi.fn(async () => "user-1"), storage: () => storage, language: () => ({ lang: "en", messages }), ...over };
  return { deps, data, store: createChatStore(deps) };
}

describe("chat session", () => {
  it("starts with the greeting and the open first question", () => {
    const { store } = setup();
    expect(store.get()).toEqual(NEW_SESSION);
    expect(store.get().question.chips).toHaveLength(1);
  });

  it("shows the student's message at once, then the reply with its question", async () => {
    const { store, deps } = setup();
    const sending = store.send({ type: "text", text: "hi" }, "hi");
    expect(store.get()).toMatchObject({ status: "sending" });
    expect(store.get().log.at(-1)).toEqual({ role: "student", text: "hi" });
    expect(await sending).toBeNull();
    expect(deps.sendTurn).toHaveBeenCalledWith({ state: null, input: { type: "text", text: "hi" } });
    expect(store.get()).toMatchObject({ status: "idle", question, pending: null });
    expect(store.get().log.at(-1)).toEqual({ role: "ufuqly", reply: "Got it.", question: question.text, records: [] });
  });

  it("remembers the language a new question came in, so it isn't asked for again", async () => {
    let lang: "en" | "ur" = "en";
    const sendTurn = vi.fn(async () => turn);
    const { store } = setup({ sendTurn, language: () => ({ lang, messages }) });
    await store.send({ type: "text", text: "hi" }, "hi");
    lang = "ur";
    await store.send({ type: "text", text: "salam" }, "salam");
    await store.translate();
    expect(sendTurn).toHaveBeenCalledTimes(2);
  });

  it("ignores a second message while one is on its way", async () => {
    const { store, deps } = setup();
    await Promise.all([store.send({ type: "text", text: "one" }, "one"), store.send({ type: "text", text: "two" }, "two")]);
    expect(deps.sendTurn).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed message and sends it again without repeating it in the log", async () => {
    const sendTurn = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(turn);
    const { store } = setup({ sendTurn });
    await store.send({ type: "text", text: "hi" }, "hi");
    expect(store.get().status).toBe("turn_failed");
    await store.retry();
    expect(store.get().status).toBe("idle");
    expect(store.get().log.filter((i) => i.role === "student")).toHaveLength(1);
  });

  it("says when the connection has used up its messages; a tapped option still goes through", async () => {
    const sendTurn = vi.fn().mockRejectedValueOnce(Object.assign(new Error("429"), { status: 429 })).mockResolvedValue(turn);
    const { store } = setup({ sendTurn });
    await store.send({ type: "text", text: "hi" }, "hi");
    expect(store.get().status).toBe("turn_limited");
    await store.send({ type: "chip", question: "birthYear", value: "2008" }, "2008");
    expect(store.get().status).toBe("idle");
  });

  it("comes back after a reload, and offers to resend a turn the reload cut off", async () => {
    const first = setup();
    await first.store.send({ type: "text", text: "hi" }, "hi");
    expect(createChatStore(first.deps).get()).toEqual(first.store.get());

    const cut = setup({ sendTurn: () => new Promise(() => {}) });
    void cut.store.send({ type: "text", text: "hi" }, "hi");
    expect(createChatStore(cut.deps).get()).toMatchObject({ status: "turn_failed", pending: { type: "text", text: "hi" } });
  });

  it("starts over when the saved chat can't be read, and works without storage", async () => {
    const { data, deps } = setup();
    data.set("ufuqly-chat-v1", "{broken");
    expect(createChatStore(deps).get()).toEqual(NEW_SESSION);
    const blocked = setup({ storage: () => null });
    await blocked.store.send({ type: "text", text: "hi" }, "hi");
    expect(blocked.store.get().status).toBe("idle");
  });

  it("builds the plan after Looks right; the summary stays until it is built", async () => {
    const summary = { id: "summary" as const, text: "Here's what I have.", chips: [{ value: "looks_right", label: "Looks right" }], multi: false };
    const sendTurn = vi
      .fn()
      .mockResolvedValueOnce({ ...turn, question: summary })
      .mockResolvedValue({ ...turn, reply: "Great.", question: null, complete: true });
    const savePlan = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("user-1");
    const { store } = setup({ sendTurn, savePlan });
    const looksRight = () => store.send({ type: "chip", question: "summary", value: "looks_right" }, "Looks right");
    await store.send({ type: "text", text: "hi" }, "hi");
    expect(await looksRight()).toBeNull();
    expect(store.get()).toMatchObject({ status: "save_failed", question: summary });
    expect(await looksRight()).toBe("user-1");
    expect(store.get()).toMatchObject({ status: "idle", question: { id: "plan" }, state: { planned: true } });
  });

  it("starts from the saved profile on the plan page, unless this tab already has a chat", async () => {
    const fresh = setup();
    fresh.store.openPlan({ birthYear: 2008 });
    expect(fresh.store.get()).toMatchObject({ question: { id: "plan" }, state: { planned: true, facts: { birthYear: 2008 } } });
    const { store } = setup();
    await store.send({ type: "text", text: "hi" }, "hi");
    store.openPlan({ birthYear: 2008 });
    expect(store.get().question).toEqual(question);
  });

  it("starts again when another plan was opened from Google", async () => {
    const { store } = setup();
    await store.send({ type: "text", text: "hi" }, "hi");
    store.openPlan({ birthYear: 2009 }, true);
    expect(store.get()).toMatchObject({ status: "idle", pending: null, question: { id: "plan" }, state: { planned: true, facts: { birthYear: 2009 } } });
    expect(store.get().log).toHaveLength(1);
  });
});
