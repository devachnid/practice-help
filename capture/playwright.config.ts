import { defineConfig } from '@playwright/test';

// Separate from the site-test config (playwright.config.ts); `npm run capture` uses this one.
export default defineConfig({
  testDir: 'scenarios',
  testMatch: '**/*.capture.ts',
  outputDir: '.work/test-results',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  reporter: 'list',
  use: {
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    launchOptions: {
      args: ['--lang=en-GB'],
      env: { ...process.env, LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' } as Record<string, string>,
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    },
  },
});
