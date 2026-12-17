import { defineConfig, devices } from "@playwright/test";

const apiPort = process.env.E2E_API_PORT || "5000";
const webPort = process.env.E2E_WEB_PORT || "5173";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 6_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${webPort}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: [
    { command: "node backend/src/server.js", url: `http://127.0.0.1:${apiPort}/api/health`, env: { PORT: apiPort }, timeout: 30_000, reuseExistingServer: false, stdout: "pipe", stderr: "pipe" },
    { command: `npm run dev:web -- --host 127.0.0.1 --port ${webPort} --strictPort --bypass-lock`, url: `http://127.0.0.1:${webPort}`, timeout: 30_000, reuseExistingServer: false },
  ],
});
