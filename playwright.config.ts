import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.NEXT_PUBLIC_APP_URL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1366, height: 768 },
  },
});
