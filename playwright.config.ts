import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:4173';
const FILE_URL = 'http://127.0.0.1:4174';
// Never your real planner: each run saves to its own throwaway folder. Workers read this file too, so it's passed on.
process.env.E2E_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'planner-e2e-'));
const start = (port: number) => `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${port}`;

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
    // Still by default, so tests don't race the moving wallpaper. Its own tests turn motion on.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    {
      name: 'mobile-390x844',
      testIgnore: /laptop-file/,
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
  webServer: [
    // Tests here run side by side, so they keep their data in the browser only.
    { command: start(4173), url: BASE_URL, reuseExistingServer: false, timeout: 30_000, env: { PLANNER_DATA_DIR: 'off' } },
    { command: start(4174), url: FILE_URL, reuseExistingServer: false, timeout: 30_000, env: { PLANNER_DATA_DIR: process.env.E2E_DATA_DIR } },
  ],
});
