import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: [fileURLToPath(new URL("../../scripts/fakeClock.mjs", import.meta.url))],
  },
});
