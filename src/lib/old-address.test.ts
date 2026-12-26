import { getRedirectUrl, unstable_getResponseFromNextConfig as answer } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

const visit = async (url: string) => getRedirectUrl(await answer({ url, nextConfig }));

describe("the old address", () => {
  it("forwards every page to the new one, with what follows the question mark", async () => {
    expect(await visit("https://ufuqly.vercel.app/")).toBe("https://www.ufuqly.xyz/");
    expect(await visit("https://ufuqly.vercel.app/plan/abc/apply-now?google=opened")).toBe("https://www.ufuqly.xyz/plan/abc/apply-now?google=opened");
  });

  it("leaves /api alone, or the daily reminder emails would stop", async () => {
    expect(await visit("https://ufuqly.vercel.app/api/cron/reminders")).toBeNull();
  });

  it("doesn't touch the new address or a test build", async () => {
    expect(await visit("https://www.ufuqly.xyz/start")).toBeNull();
    expect(await visit("https://ufuqly-abc123.vercel.app/start")).toBeNull();
  });
});
