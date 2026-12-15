import crypto from "crypto";
import { defineConfig, devices } from "@playwright/test";

const E2E_PORT = 3105;
const E2E_SECRET =
  process.env.FLOWIK_E2E_SANDBOX_SECRET ||
  crypto.randomBytes(24).toString("hex");

process.env.FLOWIK_E2E_SANDBOX_SECRET = E2E_SECRET;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    channel: "chrome",
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop-chrome",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npx next start -p ${E2E_PORT}`,
    url: `http://127.0.0.1:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      FLOWIK_E2E_SANDBOX: "1",
      FLOWIK_E2E_SANDBOX_SECRET: E2E_SECRET,
      NEXT_PUBLIC_SUPABASE_URL:
        process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "example-anon-key-for-e2e",
    },
  },
});
