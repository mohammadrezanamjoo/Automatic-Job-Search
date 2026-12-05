import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.js",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:3199",
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/server.js",
    url: "http://127.0.0.1:3199/api/health",
    reuseExistingServer: false,
  },
});
