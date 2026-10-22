import { defineConfig, devices } from '@playwright/test';
import { choixCookiesFait } from './e2e/consentement';

/**
 * Campagne d'audit (docs/audit) : le site en mode PRODUCTION sur la base LOCALE,
 * des comptes jetables pour chaque rôle, des données croisées entre deux clients
 * et deux prestataires. Rien ne touche la production.
 *   pnpm --filter web test:audit
 */
export default defineConfig({
  testDir: './e2e/audit',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'e2e/audit/.resultats.json' }]],
  globalSetup: './e2e/audit/preparation.ts',
  globalTeardown: './e2e/audit/nettoyage.ts',
  use: {
    baseURL: 'http://localhost:3400',
    locale: 'fr-FR',
    storageState: choixCookiesFait,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, grepInvert: /@webkit|@mobile/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@webkit/ },
    // Firefox : ce qui dépend du navigateur (affichage, mot de passe, CAPTCHA, connexion).
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /NAV-00|MDP-00[1-4]|CAPTCHA-00|WEB-020/ },
    { name: 'telephone', use: { ...devices['iPhone 13'] }, grep: /@mobile/ },
  ],
  webServer: {
    command: 'node e2e/audit/serveur.mjs',
    url: 'http://localhost:3400/recherche',
    reuseExistingServer: false,
    timeout: 420_000,
  },
});
