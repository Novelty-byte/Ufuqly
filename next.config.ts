import type { NextConfig } from "next";

// The student pages are built once per language, under app/[lang]. The `lang` cookie picks one; the address
// stays the same. These are routing rules, so a visit runs no code of ours.
const STUDENT_PAGES = ["/", "/start", "/example/:path*", "/plan/:path*", "/s/:path*", "/us/:path*", "/c/:path*", "/saved", "/share/:path*", "/settings", "/compete", "/check", "/privacy", "/terms"];
// Every address that no page has goes to our own 404 page. The student pages above are already under /en or /ur by then.
const NO_PAGE = "/:path((?!(?:en|ur|admin|api|auth|_next)(?:/|$)).+)";
const to = (lang: string, source: string) => `/${lang}${source === "/" ? "" : source}`;

const nextConfig: NextConfig = {
  redirects: async () => [
    // The old address. Plans live in the browser per address, so everyone should start on the same one.
    // Not /api: Vercel calls the reminder job on the old address, and its scheduled jobs don't follow redirects.
    { source: "/:path((?!api/).*)", has: [{ type: "host", value: "ufuqly\\.vercel\\.app" }], destination: "https://www.ufuqly.xyz/:path", permanent: false },
    // The [lang] part of a route is ours alone: an address that has it would ignore the student's own choice.
    { source: "/:lang(en|ur)", destination: "/", permanent: false },
    { source: "/:lang(en|ur)/:path+", destination: "/:path+", permanent: false },
  ],
  rewrites: async () => ({
    beforeFiles: [
      ...STUDENT_PAGES.map((source) => ({ source, has: [{ type: "cookie" as const, key: "lang", value: "ur" }], destination: to("ur", source) })),
      ...STUDENT_PAGES.map((source) => ({ source, destination: to("en", source) })),
    ],
    afterFiles: [
      { source: NO_PAGE, has: [{ type: "cookie" as const, key: "lang", value: "ur" }], destination: "/ur/not-here" },
      { source: NO_PAGE, destination: "/en/not-here" },
    ],
    fallback: [],
  }),
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // No other site may show ours in a frame, so nobody can be tricked into clicking an admin button.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
