import { defineConfig } from "@playwright/test";

// Runs against the production build, or against a deployed site: E2E_URL=https://www.ufuqly.xyz
// It uses the Chrome already on the computer.
const site = process.env.E2E_URL;
/** The only admin on the test server. The address can't receive mail. */
export const TEST_ADMIN = "e2e-admin@ufuqly.example.com";
/** Where the test server sends its emails: e2e/us.spec.ts listens there, so none reaches Brevo. */
export const MAIL_PORT = 3199;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 }, // the database is far away, and the tests share the computer with the site
  reporter: "list",
  use: { baseURL: site ?? "http://localhost:3100", channel: "chrome", trace: "retain-on-failure", actionTimeout: 15_000 },
  projects: [
    { name: "phone", testIgnore: ["desktop.spec.ts", "flight.spec.ts"], use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "desktop", testMatch: ["desktop.spec.ts", "landing.spec.ts", "story.spec.ts", "flight.spec.ts"], use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: site ? undefined : { command: "npm run build && npx next start -p 3100", url: "http://localhost:3100", env: { ADMIN_EMAILS: TEST_ADMIN, BREVO_API_URL: `http://127.0.0.1:${MAIL_PORT}` }, reuseExistingServer: true, timeout: 300_000 },
});
