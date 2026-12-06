import { defineConfig } from '@playwright/test';

/**
 * E2E del CRM y del panel superadmin. Corren contra una base de PRUEBA local
 * (crm_test_* en la MySQL de desarrollo): e2e/global-setup.ts levanta el
 * backend de ../autoatento-backend con testing/e2e-servidor.js y un Vite
 * propio apuntado a ese backend. Nunca tocan producción.
 *
 *   npm run e2e            (necesita el .env del backend con DEV_MYSQL_URL)
 *
 * Navegador: Chrome instalado (channel "chrome"). Para usar el Chromium de
 * Playwright: E2E_NAVEGADOR=chromium (antes, npx playwright install chromium).
 */
const canal = process.env.E2E_NAVEGADOR === 'chromium' ? undefined : (process.env.E2E_NAVEGADOR || 'chrome');

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // Los flujos comparten el tenant de prueba (bajas, cupos, suspensiones): de a uno y en orden
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    channel: canal,
    headless: true,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
    screenshot: 'only-on-failure',
    trace: 'off',
  },
});
