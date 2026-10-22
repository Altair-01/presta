import { defineConfig, devices } from '@playwright/test';
import { choixCookiesFait } from './e2e/consentement';

/**
 * Tests de bout en bout de l'espace administrateur, sur la base LOCALE
 * (supabase start + supabase functions serve). La préparation crée des comptes
 * de test jetables et les supprime à la fin ; rien ne touche la production.
 *   pnpm --filter web test:e2e
 */
export default defineConfig({
  testDir: './e2e',
  // La campagne d'audit a son propre banc (playwright.audit.config.ts).
  testIgnore: ['audit/**'],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  globalSetup: './e2e/preparation.ts',
  globalTeardown: './e2e/nettoyage.ts',
  use: {
    baseURL: 'http://localhost:3300',
    locale: 'fr-FR',
    storageState: choixCookiesFait,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile/ },
    { name: 'telephone', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: {
    command: 'npx next dev --port 3300',
    url: 'http://localhost:3300/recherche',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
