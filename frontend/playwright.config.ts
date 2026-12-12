import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: start the real backend (dev profile, fresh H2 database) and the Vite dev server,
 * then drive the app in Chromium. Run with `npx playwright test` from the frontend folder.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5180",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1280, height: 860 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } }],
  webServer: [
    {
      command: "mvn -B -q -Dspring-boot.run.profiles=dev spring-boot:run",
      cwd: "../backend",
      url: "http://localhost:8090/actuator/health",
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      env: { DB_URL: "jdbc:h2:mem:e2e;DB_CLOSE_DELAY=-1", UPLOAD_DIR: "../frontend/test-results/uploads" },
    },
    {
      command: "npm run dev",
      url: "http://localhost:5180",
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
