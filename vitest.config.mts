// Tests unitaires (audit du 01/10/2026, ANO-044) : fonctions pures partagées
// (schémas de saisie, adresses, vignettes, mesure). `pnpm test`.
// Les parcours complets restent dans les tests de bout en bout (Playwright) et
// de la base (pgTAP).
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) } },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/web/src/**/*.test.ts', 'apps/mobile/src/**/*.test.ts', 'config/**/*.test.ts'],
    environment: 'node',
  },
});
