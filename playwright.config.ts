import { defineConfig } from '@playwright/test';

const launchOptions = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};

// Two builds, both with the _fixtures test pages:
//   default  -> dist/        on :4321  (runs every spec; what later site tests run against)
//   drafts   -> dist-drafts/ on :4322  (SHOW_DRAFTS=1 OUT_DIR=dist-drafts, set only by serve-test-sites.sh; drafts.spec.ts, smoke.spec.ts and the draft pages in a11y.spec.ts)
export default defineConfig({
  testDir: 'tests/site',
  webServer: {
    command: './scripts/serve-test-sites.sh',
    url: 'http://localhost:4322',
    reuseExistingServer: false,
    timeout: 300_000,
  },
  projects: [
    {
      name: 'default',
      use: { baseURL: 'http://localhost:4321', launchOptions },
    },
    {
      name: 'drafts',
      testMatch: /(drafts|a11y|smoke)\.spec\.ts/,
      use: { baseURL: 'http://localhost:4322', launchOptions },
    },
  ],
});
