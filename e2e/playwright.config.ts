import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { validateEnv } from './helpers/env';

/**
 * Read environment variables from .env.e2e (next to this config file).
 * In CI the variables come from GitHub Actions secrets instead.
 */
const envFile = path.resolve(__dirname, '..', 'frontend', '.env.e2e');

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
} else if (!process.env.CI) {
  console.warn(
    'Warning: frontend/.env.e2e file not found. Please create it based on frontend/.env.e2e.example.',
  );
}

validateEnv();

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: '.',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    /* E2E_APP_URL is required (validated above). Locally it is usually http://localhost:4200 */
    baseURL: process.env.E2E_APP_URL,

    /* Collect trace and screenshot when retrying the failed test.*/
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

});
