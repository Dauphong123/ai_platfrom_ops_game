import { defineConfig } from '@playwright/test';

// Uses the Chrome that is already installed. SMOKE_CHROME can point at another Chromium-based browser.
const browser = process.env.SMOKE_CHROME
  ? { launchOptions: { executablePath: process.env.SMOKE_CHROME } }
  : { channel: 'chrome' };

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    ...browser,
    viewport: { width: 1280, height: 800 },
    actionTimeout: 5_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  }
});
