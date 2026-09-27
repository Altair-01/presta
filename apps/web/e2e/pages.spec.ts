import { expect, test } from '@playwright/test';
import { lire } from './local';
import { pagesAdmin, seConnecter } from './aides';

/** Chaque page de l'administration s'ouvre, sans état d'erreur ni refus, pour un Super Admin. */
test('toutes les pages de l’administration se chargent', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super);
  const pages = pagesAdmin(d);
  const erreurs: string[] = [];
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  for (const [adresse, titre] of pages) {
    await page.goto(adresse);
    await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByText('Une erreur est survenue')).toHaveCount(0);
    await expect(page.getByText('Accès refusé')).toHaveCount(0);
  }
  expect(erreurs.filter((e) => /Content Security Policy|Uncaught|TypeError/.test(e))).toEqual([]);
});
