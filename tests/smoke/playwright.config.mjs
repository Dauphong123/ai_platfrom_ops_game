import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

// Uses the Chrome that is already installed. SMOKE_CHROME can point at another Chromium-based browser.
const browser = process.env.SMOKE_CHROME
  ? { launchOptions: { executablePath: process.env.SMOKE_CHROME } }
  : { channel: 'chrome' };

// GitHub uploads test-results. On a computer the project can be in a slow shared folder, where writing the traces
// doubles the time of the tests.
const outputDir = process.env.CI ? 'test-results' : path.join(os.tmpdir(), 'runbook-smoke-results');

export default defineConfig({
  testDir: '.',
  outputDir,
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
