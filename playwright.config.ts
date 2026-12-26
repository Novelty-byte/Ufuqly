import { defineConfig } from "@playwright/test";

// Runs against the production build, or against a deployed site: E2E_URL=https://www.ufuqly.xyz
// It uses the Chrome already on the computer.
const site = process.env.E2E_URL;
/** The only admin on the test server. The address can't receive mail. */
export const TEST_ADMIN = "e2e-admin@ufuqly.example.com";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  reporter: "list",
  use: { baseURL: site ?? "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "phone", testMatch: ["phone.spec.ts", "plan.spec.ts", "example.spec.ts", "us.spec.ts", "phase6.spec.ts", "saved.spec.ts", "google.spec.ts", "admin.spec.ts", "landing.spec.ts", "story.spec.ts", "flight.spec.ts"], use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "desktop", testMatch: ["desktop.spec.ts", "landing.spec.ts", "story.spec.ts", "flight.spec.ts"], use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: site ? undefined : { command: "npm run build && npx next start -p 3100", url: "http://localhost:3100", env: { ADMIN_EMAILS: TEST_ADMIN }, reuseExistingServer: true, timeout: 300_000 },
});
