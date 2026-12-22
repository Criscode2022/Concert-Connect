import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/test/**/*.test.ts"],
    globalSetup: ["src/test/global-setup.ts"],
    setupFiles: ["src/test/setup.ts"],
    env: { LOG_LEVEL: "silent", NODE_ENV: "production" },
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
