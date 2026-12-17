import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 6_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:5173", trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: [
    { command: "node backend/src/server.js", url: "http://127.0.0.1:5000/api/health", timeout: 30_000, reuseExistingServer: false, stdout: "pipe", stderr: "pipe" },
    { command: "npm run dev:web -- --host 127.0.0.1 --port 5173", url: "http://127.0.0.1:5173", timeout: 30_000, reuseExistingServer: false },
  ],
});
