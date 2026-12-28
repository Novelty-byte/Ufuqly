import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { connectionOf, HOURLY, overLimit } from "./limit";

const from = (ip?: string) => new Request("https://ufuqly.example/api/check", { headers: ip ? { "x-forwarded-for": ip } : {} });
const at = (answer: { data: number | null; error: { code: string } | null }) => {
  const rpc = vi.fn<(name: string, args: Record<string, string>) => Promise<typeof answer>>(async () => answer);
  return { rpc, at: { db: { rpc } as unknown as SupabaseClient, serverKey: "k".repeat(32) } };
};

describe("one internet connection", () => {
  it("is an IPv4 address, or the half of an IPv6 address that names the home or phone", () => {
    expect(connectionOf("203.0.113.7")).toBe("203.0.113.7");
    expect(connectionOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(connectionOf("2400:ADC5:01:2:3:4:5:6")).toBe("2400:adc5:1:2");
    expect(connectionOf("2400:adc5:1:2::9")).toBe("2400:adc5:1:2");
    expect(connectionOf("2001:db8::1")).toBe("2001:db8:0:0");
  });
});

describe("the hourly limit", () => {
  it("lets the last allowed request through and stops the next one", async () => {
    expect(await overLimit(from("203.0.113.7"), "check", at({ data: HOURLY.check, error: null }).at)).toBe(false);
    expect(await overLimit(from("203.0.113.7"), "check", at({ data: HOURLY.check + 1, error: null }).at)).toBe(true);
  });

  it("sends the database a scrambled address, never the address", async () => {
    const { rpc, at: where } = at({ data: 1, error: null });
    await overLimit(from("203.0.113.7"), "chat", where);
    await overLimit(from("203.0.113.8"), "chat", where);
    const [one, other] = rpc.mock.calls.map(([, args]) => args);
    expect(one).toMatchObject({ p_what: "chat", p_who: expect.stringMatching(/^[\w-]{43}$/) });
    expect(one.p_who).not.toBe(other.p_who);
  });

  it("stops nobody when it can't count", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await overLimit(from("203.0.113.7"), "chat", at({ data: null, error: { code: "PGRST202" } }).at)).toBe(false);
    const { rpc, at: where } = at({ data: 999, error: null });
    expect(await overLimit(from(), "chat", where)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
