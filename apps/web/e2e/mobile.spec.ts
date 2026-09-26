import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

test('@mobile menu repliable et tableaux en cartes', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/utilisateurs');
  const nav = page.getByRole('navigation', { name: 'Administration' });
  await expect(nav).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(nav).toBeVisible();
  await nav.getByRole('link', { name: 'Prestataires' }).click();
  await expect(nav).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Prestataires' })).toBeVisible();
  const cellule = page.locator('table.tableau td').first();
  await expect(cellule).toBeVisible();
  expect(await cellule.evaluate((el) => getComputedStyle(el.closest('tr')!).display)).toBe('block');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
