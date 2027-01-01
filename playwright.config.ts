import { defineConfig } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:4173';

// Runs against the production build: run `pnpm build` first.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    colorScheme: 'dark',
  },
  projects: [
    {
      name: 'mobile-390x844',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'desktop-1440x900',
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 4173',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
