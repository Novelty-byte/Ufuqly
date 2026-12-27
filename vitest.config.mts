import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The same "@/…" path alias as tsconfig.json, so tests import the way the app does.
export default defineConfig({
  // e2e/ holds the Playwright tests. The files share one environment, which halves the start-up; a busy computer gets more than 5 s.
  test: { include: ["src/**/*.test.ts"], isolate: false, testTimeout: 20_000 },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
