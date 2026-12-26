import { defineConfig } from "@playwright/test";
import { baseURL, supabaseURL, target } from "./e2e/target";

process.env.PLAYWRIGHT_BROWSERS_PATH = "0";
const reusePublic = !target && process.env.E2E_REUSE_PUBLIC === "1";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  retries: 0,
  reporter: "list",
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: reusePublic ? "http://localhost:3000" : baseURL,
    browserName: "chromium",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "off",
    video: "off",
  },
  webServer: reusePublic ? undefined : {
    command: "node node_modules/next/dist/bin/next dev --hostname localhost --port 3100",
    url: baseURL + "/demo",
    reuseExistingServer: false,
    timeout: 120000,
    stdout: "ignore",
    env: {
      NEXT_PUBLIC_JOBTRACK_E2E: "1",
      NEXT_PUBLIC_SUPABASE_URL: supabaseURL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: target?.key ?? "sb_publishable_smoke_only",
      E2E_EMAIL_A: "", E2E_PASSWORD_A: "", E2E_EMAIL_B: "", E2E_PASSWORD_B: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
