import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The same "@/…" path alias as tsconfig.json, so tests import the way the app does.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"] }, // e2e/ holds the Playwright tests
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
