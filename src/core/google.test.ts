import { describe, expect, it } from "vitest";
import { accountOf, keepsGoogles, onArrival, type Account } from "./google";

const google = { sub: "g", email: "hina@example.com", is_anonymous: false, app_metadata: { provider: "google", providers: ["google"] } };

describe("whose browser this is", () => {
  it("tells an account without a login from one saved to Google", () => {
    expect(accountOf({ sub: "a", is_anonymous: true, app_metadata: {} })).toEqual({ id: "a", hidden: true, google: null });
    expect(accountOf(google)).toEqual({ id: "g", hidden: false, google: "h•••@example.com" });
    expect(accountOf({ ...google, app_metadata: { provider: "email", providers: ["email", "google"] } })?.google).toBe("h•••@example.com");
  });
  it("an admin's emailed login isn't Google", () => {
    expect(accountOf({ ...google, app_metadata: { provider: "email", providers: ["email"], role: "admin" } })).toEqual({ id: "g", hidden: false, google: null });
  });
  it("nobody without a session", () => {
    for (const none of [null, undefined, {}]) expect(accountOf(none)).toBeNull();
  });
});

describe("after Google", () => {
  const here: Account = { id: "a", hidden: true, google: null };
  const there: Account = { id: "g", hidden: false, google: "h•••@example.com" };
  it("asks only when both have a plan", () => {
    expect(onArrival(here, there, { here: true, google: true })).toBe("ask");
    expect(onArrival(here, there, { here: true, google: false })).toBe("join");
    expect(onArrival(here, there, { here: false, google: true })).toBe("join");
    expect(onArrival(here, there, { here: false, google: false })).toBe("join");
  });
  it("a new device, and an account that has a login already, only open the Google one", () => {
    expect(onArrival(null, there, { here: false, google: true })).toBe("open");
    expect(onArrival({ id: "b", hidden: false, google: "x•••@example.com" }, there, { here: true, google: true })).toBe("open");
    expect(onArrival({ id: "b", hidden: false, google: null }, there, { here: true, google: false })).toBe("open");
  });
  it("the same account again changes nothing", () => {
    expect(onArrival(there, there, { here: true, google: true })).toBe("same");
  });
});

describe("whose answers and plan stay", () => {
  it("this browser's only when it has more than Google's account", () => {
    expect(keepsGoogles("plan", "answers")).toBe(false);
    expect(keepsGoogles("plan", "nothing")).toBe(false);
    expect(keepsGoogles("answers", "nothing")).toBe(false);
    expect(keepsGoogles("answers", "plan")).toBe(true);
  });
  it("answers without a plan aren't lost to a browser that has nothing", () => {
    expect(keepsGoogles("nothing", "answers")).toBe(true);
    expect(keepsGoogles("answers", "answers")).toBe(true);
  });
});
