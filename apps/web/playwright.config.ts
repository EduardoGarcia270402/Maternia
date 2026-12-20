import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

// Requiere la pila en marcha (`npm run dev` o `docker compose --profile app up`) y datos de demostración (`npm run db:seed`).
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173', locale: 'es-EC', timezoneId: 'America/Guayaquil', trace: 'retain-on-failure', screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}
  },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1366, height: 800 } }, testIgnore: /adaptable\.spec\.ts/ },
    { name: 'tablet', use: { viewport: { width: 820, height: 1100 } }, testMatch: /adaptable\.spec\.ts/ }
  ]
});
