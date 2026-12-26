import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4301);

/** Browser tests of the built page (`npm run build` first). CHROMIUM: a browser to use in place of Playwright's own. */
export default defineConfig({
  testDir: "e2e",
  timeout: 40_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${port}/`, locale: "ko-KR", timezoneId: "Asia/Seoul", viewport: { width: 1440, height: 900 }, launchOptions: { executablePath: process.env.CHROMIUM } },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, port, reuseExistingServer: true },
});
