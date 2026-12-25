import { defineConfig } from '@playwright/test';
import { APP_URL, SERVER_PORT, WEB_PORT } from './e2e/settings.ts';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: APP_URL,
    // The Chrome already on your computer, so there is no browser to download.
    channel: 'chrome',
  },
  webServer: [
    { command: 'node e2e/server.ts', url: `http://localhost:${SERVER_PORT}/api/health` },
    {
      // The built app rather than the dev server, because Vite allows only one of those at a time.
      command: `npm run build && npm exec -w @vibey/web -- vite preview --port ${WEB_PORT} --strictPort`,
      url: APP_URL,
      env: { APP_URL, PORT: String(SERVER_PORT) },
    },
  ],
});
