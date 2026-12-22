// Follows a post's link on the server (UFUQLY_BUILD_NOTES.md section 1, web check 2): http and https only, at
// most 5 hops, 5 s in all, no cookies, no JavaScript, and never an address inside a network. The address is
// checked at the moment of connecting, so a name that changes its answer between two lookups gains nothing.
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { LinkCheck } from "@/core/check/verdict";

export const MAX_HOPS = 5;
export const FOLLOW_MS = 5_000;

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
// The public part of IPv6, and the pieces of it that wrap an IPv4 address or are only for examples.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) blocked.addSubnet(net, prefix, "ipv6");

export function isPublicIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !blocked.check(ip, "ipv4");
  return version === 6 && publicV6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
}

class PrivateAddress extends Error {}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (addresses.length === 0 || !addresses.every((a) => isPublicIp(a.address))) return callback(new PrivateAddress(hostname), "", 0);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** One request: where it redirects to, or null when the page answers for itself. The body is never read. */
export type Hop = (url: URL, signal: AbortSignal) => Promise<string | null>;

const requestHop: Hop = (url, signal) =>
  new Promise((resolve, reject) => {
    const { request } = url.protocol === "https:" ? https : http;
    const headers = { "User-Agent": "Mozilla/5.0 (compatible; LinkCheck/1.0)", Accept: "text/html,*/*;q=0.5" };
    request(url, { method: "GET", agent: false, lookup: publicLookup, signal, headers }, (response) => {
      const { statusCode = 0 } = response;
      resolve(statusCode >= 300 && statusCode < 400 && statusCode !== 304 ? (response.headers.location ?? null) : null);
      response.destroy();
    })
      .on("error", reject)
      .end();
  });

const PORTS = new Set(["", "80", "443", "8080", "8443"]);

/** Never throws: a link that can't be followed is `failed`, and one that points inside a network is `private`. */
export async function followLink(link: string, signal?: AbortSignal, hop: Hop = requestHop): Promise<LinkCheck> {
  const limit = AbortSignal.any([AbortSignal.timeout(FOLLOW_MS), ...(signal ? [signal] : [])]);
  let url = new URL(link);
  let hops = 0;
  const result = (status: LinkCheck["status"]): LinkCheck => ({ url: link, status, finalUrl: url.href, hops });
  try {
    for (;;) {
      if (!/^https?:$/.test(url.protocol) || !PORTS.has(url.port)) return result("failed");
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) ? !isPublicIp(host) : /(?:^|\.)(?:localhost|local|internal|lan|home|corp)\.?$/i.test(host)) return result("private");
      url.username = url.password = "";
      const next = await hop(url, limit);
      if (next === null) return result("opened");
      if (++hops > MAX_HOPS) return result("failed");
      url = new URL(next, url);
    }
  } catch (e) {
    return result(e instanceof PrivateAddress ? "private" : "failed");
  }
}
