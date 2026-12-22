import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  workers: 1,
  use: {
    actionTimeout: 10000,
    baseURL: "http://127.0.0.1:4195",
    channel: process.env.PW_CHANNEL || "chrome",
    viewport: { width: 1440, height: 950 },
    screenshot: "only-on-failure",
  },
  globalSetup: "./e2e/server.js",
});
