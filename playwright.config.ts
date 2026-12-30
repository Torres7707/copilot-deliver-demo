import { defineConfig, devices } from '@playwright/test';

const mobileDevice = devices['Pixel 7'] ?? devices['iPhone 14'];

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    [
      './tests/e2e/copilot-deliver-reporter.mjs',
      { outputFile: '.copilot-deliver/evidence/playwright-raw.json' },
    ],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off',
  },
  webServer: {
    command: 'pnpm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...mobileDevice, viewport: { width: 390, height: 844 } },
    },
  ],
});
