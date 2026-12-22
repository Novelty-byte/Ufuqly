import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { followLink, isPublicIp, MAX_HOPS, type Hop } from "./follow";

/** Redirects from a table; a link that isn't in it answers for itself. */
const redirects = (table: Record<string, string>): Hop => async (url) => table[url.href] ?? null;

describe("public and private addresses", () => {
  it("refuses every kind of private, local or reserved address", () => {
    const refused = ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.10", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255"];
    const refusedV6 = ["::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1"];
    expect([...refused, ...refusedV6].filter(isPublicIp)).toEqual([]);
    expect(["8.8.8.8", "172.32.0.1", "203.124.40.1", "2606:4700::1111"].every(isPublicIp)).toBe(true);
  });
});

describe("following a link", () => {
  it("ends where the redirects end, and counts them", async () => {
    const hop = redirects({ "https://bit.ly/x": "https://a.example/one", "https://a.example/one": "/two" });
    expect(await followLink("https://bit.ly/x", undefined, hop)).toEqual({ url: "https://bit.ly/x", status: "opened", finalUrl: "https://a.example/two", hops: 2 });
  });

  it("refuses a private address before any request, straight away or after a redirect", async () => {
    const hop = vi.fn(redirects({ "https://bit.ly/x": "http://169.254.169.254/latest/meta-data/" }));
    for (const link of ["http://192.168.1.10/apply", "http://127.0.0.1:8080/", "http://[::1]/", "http://2130706433/", "http://0x7f.1/", "http://localhost/", "http://printer.local/"]) {
      expect((await followLink(link, undefined, hop)).status, link).toBe("private");
    }
    expect(hop).not.toHaveBeenCalled();
    expect((await followLink("https://bit.ly/x", undefined, hop)).status).toBe("private");
    expect(hop).toHaveBeenCalledTimes(1);
  });

  it("stops after 5 hops, and at anything that isn't http, https or a web port", async () => {
    const loop: Hop = async (url) => `https://loop.example/${Number(url.pathname.slice(1)) + 1}`;
    expect(await followLink("https://loop.example/0", undefined, loop)).toMatchObject({ status: "failed", hops: MAX_HOPS + 1 });
    for (const next of ["file:///etc/passwd", "intent://x#Intent;end", "https://a.example:22/"]) {
      expect((await followLink("https://bit.ly/x", undefined, redirects({ "https://bit.ly/x": next }))).status, next).toBe("failed");
    }
  });

  it("gives up when the time is over", async () => {
    const never: Hop = (_, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    expect((await followLink("https://slow.example/", AbortSignal.timeout(20), never)).status).toBe("failed");
  });

  it("sends no login details from the link", async () => {
    const seen: string[] = [];
    await followLink("https://user:secret@a.example/", undefined, async (url) => (seen.push(url.href), null));
    expect(seen).toEqual(["https://a.example/"]);
  });
});

describe("the real request", () => {
  let server: Server;
  let requests = 0;
  beforeAll(async () => {
    server = createServer((_, response) => (requests++, response.end("inside"))).listen(8443, "127.0.0.1");
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
  });
  afterAll(() => void server.close());

  // "localhost." and names like it are refused by name; this one is refused by the address it resolves to.
  it("refuses a public-looking name that resolves to this computer, and never connects", async () => {
    vi.resetModules();
    vi.doMock("node:dns", () => ({ lookup: (_h: string, _o: object, done: (e: null, a: object[]) => void) => done(null, [{ address: "127.0.0.1", family: 4 }]) }));
    const { followLink: follow } = await import("./follow");
    const { port } = server.address() as AddressInfo;
    expect((await follow(`http://hec-scholarships.example:${port}/`)).status).toBe("private");
    expect(requests).toBe(0);
    vi.doUnmock("node:dns");
  });
});
