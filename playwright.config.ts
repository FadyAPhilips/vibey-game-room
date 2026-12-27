import { defineConfig } from '@playwright/test';
import { APP_URL } from './e2e/settings.ts';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: APP_URL,
    // The Chrome already on your computer, so there is no browser to download.
    channel: 'chrome',
  },
  webServer: { command: 'npm run build && node e2e/server.ts', url: `${APP_URL}/api/health` },
});
