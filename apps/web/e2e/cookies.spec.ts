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

// Détail des cookies (05/11/2026) : la politique y renvoie, et chaque cookie que le site dépose
// figure dans le tableau — un cookie nouveau sans sa ligne fait échouer ce test.
test('détail des cookies : lien depuis la politique, et chaque cookie déposé est listé', async ({ page, context }) => {
  await page.goto('/?langue=fr');
  await page.getByRole('region', { name: 'Vos choix sur ce site' }).getByRole('button', { name: 'Accepter' }).click();
  await page.goto('/confidentialite');
  await page.getByRole('link', { name: 'Voir le détail des cookies' }).click();
  await expect(page).toHaveURL(/\/cookies$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Détail des cookies' })).toBeVisible();
  const tableaux = (await page.locator('table').allInnerTexts()).join('\n');
  for (const nom of ['sb-…-auth-token', 'presta-ouverture', 'presta-activite', 'presta-apercu', 'langue', 'consentement']) {
    expect(tableaux, nom).toContain(nom);
  }
  const deposes = (await context.cookies()).map((c) => c.name);
  expect(deposes).toContain('consentement');
  for (const nom of deposes) {
    const generique = nom.replace(/^sb-[^-]+(-auth-token.*?)(\.\d+)?$/, 'sb-…$1');
    expect(tableaux, `cookie « ${nom} » absent du détail`).toContain(generique);
  }
});
