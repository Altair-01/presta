// Tests unitaires : fonctions pures partagées et régressions des hooks / écrans
// mobiles avec sources contrôlées (sans réseau ni appareil). `pnpm test`.
// Les parcours complets restent dans les tests de bout en bout (Playwright) et
// de la base (pgTAP).
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) } },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/web/src/**/*.test.{ts,tsx}', 'apps/mobile/src/**/*.test.{ts,tsx}', 'config/**/*.test.ts'],
    environment: 'node',
  },
});
