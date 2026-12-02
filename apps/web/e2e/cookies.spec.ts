import { expect, test } from '@playwright/test';

// Le bandeau de la première visite : sans choix enregistré, il s'affiche ; refuser est aussi simple
// qu'accepter ; le choix est retenu ; « Gérer les cookies » le rouvre (22/10/2026).
test.use({ storageState: { cookies: [], origins: [] } });

test('bandeau des cookies : refuser, rouvrir, accepter', async ({ page, context }) => {
  await page.goto('/');
  const bandeau = page.getByRole('region', { name: 'Vos choix sur ce site' });
  await expect(bandeau).toBeVisible();
  await expect(bandeau.getByRole('link', { name: 'En savoir plus' })).toHaveAttribute('href', '/confidentialite?langue=fr');

  await bandeau.getByRole('button', { name: 'Refuser' }).click();
  await expect(bandeau).toBeHidden();
  const choix = async () => (await context.cookies()).find((c) => c.name === 'consentement')?.value;
  expect(await choix()).toBe('refus');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Vos choix sur ce site' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Gérer les cookies' }).click();
  await expect(bandeau).toBeVisible();
  await bandeau.getByRole('button', { name: 'Accepter' }).click();
  await expect(bandeau).toBeHidden();
  expect(await choix()).toBe('mesure');
});

test('bandeau anglais : le lien de confidentialité conserve la langue', async ({ page }) => {
  await page.goto('/en', { waitUntil: 'networkidle' });
  const bandeau = page.getByRole('region', { name: 'Your choices on this site' });
  await expect(bandeau).toBeVisible();
  const lien = bandeau.getByRole('link', { name: 'Learn more', exact: true });
  await expect(lien).toHaveAttribute('href', '/confidentialite?langue=en');
  await lien.click();
  await expect(page).toHaveURL(/\/confidentialite\?langue=en$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

// Détail des cookies (05/11/2026) : publié avec la version 0.5, la politique y renvoie.
test('détail des cookies : publié et lié depuis la politique', async ({ page }) => {
  const reponse = await page.goto('/cookies');
  expect(reponse?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Détail des cookies' })).toBeVisible();
  await expect(page.getByText('consentement', { exact: true }).first()).toBeVisible();
  await page.goto('/confidentialite');
  await expect(page.locator('a[href="/cookies"]').first()).toBeVisible();
});
