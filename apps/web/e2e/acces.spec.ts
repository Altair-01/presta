import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

test('un visiteur est renvoyé vers la connexion', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/connexion\?retour=(%2F|\/)admin/);
});

test('un client connecté voit « Accès refusé », sans données', async ({ page }) => {
  const { comptes } = lire();
  await seConnecter(page, comptes.client, '/recherche');
  await page.goto('/admin/utilisateurs');
  await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
  await expect(page.locator('table')).toHaveCount(0);
});

test('le rôle Opérations ne voit que ses modules', async ({ page }) => {
  const { comptes } = lire();
  await seConnecter(page, comptes.ops);
  const nav = page.getByRole('navigation', { name: 'Administration' });
  await expect(nav.getByRole('link', { name: 'Prestataires' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Administrateurs' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Journal d’audit' })).toHaveCount(0);
  await page.goto('/admin/journal');
  await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
});

test('l’Admin lit les paramètres sans pouvoir les modifier (Super Admin seul)', async ({ page }) => {
  const { comptes } = lire();
  await seConnecter(page, comptes.admin, '/admin/parametres');
  await expect(page.getByText('Lecture seule : seul un Super Admin modifie les paramètres.')).toBeVisible();
  await expect(page.getByLabel('Délai de réponse d’un prestataire à une demande (heures)')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
});

test('la session reste hors de portée des scripts de la page', async ({ page }) => {
  const { comptes } = lire();
  await seConnecter(page, comptes.super);
  expect(await page.evaluate(() => document.cookie)).not.toMatch(/sb-.*auth-token/);
});
