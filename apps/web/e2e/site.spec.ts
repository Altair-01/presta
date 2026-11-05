import { expect, test } from '@playwright/test';
import { choixCookiesFait } from './consentement';

/** Le site public : la recherche d'abord, la connexion visible, la langue en bas de page. */
test('accueil : recherche, métiers, connexion', async ({ page }) => {
  await page.context().addCookies([{ name: 'langue', value: 'fr', url: 'http://localhost:3300' }]);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Le bon prestataire');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Connexion' })).toBeVisible();

  const recherche = page.getByRole('search', { name: 'Rechercher un prestataire' });
  await recherche.getByLabel('Quoi', { exact: true }).fill('Plombier');
  await recherche.getByLabel('Où', { exact: true }).fill('Dakar');
  await recherche.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(/\/recherche\?q=Plombier&zone=Dakar/);

  await page.goto('/');
  await page.locator('#metiers a').first().click();
  await expect(page).toHaveURL(/\/services\/[a-z-]+$/);
});

test('recherche : une date passée ne filtre rien, et la page le dit', async ({ page }) => {
  await page.context().addCookies([{ name: 'langue', value: 'fr', url: 'http://localhost:3300' }]);
  await page.goto('/recherche?jour=2020-01-01');
  await expect(page.getByRole('status').filter({ hasText: 'Cette date est passée' })).toBeVisible();
  // Lot 4 : le segment montre la date en toutes lettres ; la valeur vit dans le champ natif « jour ».
  await expect(page.getByRole('button', { name: /^Quand · facultatif Toutes les dates$/ })).toBeVisible();
  const quand = page.locator('input[name="jour"]');
  await expect(quand).toHaveValue('');
  await expect(quand).toHaveAttribute('min', new Date().toISOString().slice(0, 10));
  await expect(page.getByText(/\d+ vérifiés?/)).toBeVisible();
});

test('langue : automatique, puis au choix en bas de page', async ({ page, browser }) => {
  // Sans choix : la langue du navigateur.
  const anglophone = await browser.newContext({ storageState: choixCookiesFait, locale: 'en-GB' });
  const p = await anglophone.newPage();
  await p.goto('/');
  await expect(p.getByRole('heading', { level: 1 })).toContainText('The right professional');
  await anglophone.close();

  // Le choix en bas de page l'emporte, et se retient.
  await page.context().addCookies([{ name: 'langue', value: 'fr', url: 'http://localhost:3300' }]);
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The right professional');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/aide');
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  await page.getByRole('contentinfo').getByRole('button', { name: 'Français' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aide' })).toBeVisible();

  // /en est l'accueil anglais (08/10/2026), quelle que soit la langue choisie.
  await page.goto('/en');
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The right professional');
});

test('contact : pied de page et aide', async ({ page }) => {
  await page.context().addCookies([{ name: 'langue', value: 'fr', url: 'http://localhost:3300' }]);
  await page.goto('/');
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'contact@prestakonnect.com' })).toHaveAttribute(
    'href',
    'mailto:contact@prestakonnect.com',
  );
  await page.goto('/aide');
  const contact = page.locator('#contact');
  await expect(contact.getByRole('heading', { name: 'Nous contacter' })).toBeVisible();
  await expect(contact.getByRole('link', { name: 'contact@prestakonnect.com' })).toHaveAttribute('href', 'mailto:contact@prestakonnect.com');
});

test('pages publiques, robots et plan du site', async ({ page, request }) => {
  await page.context().addCookies([{ name: 'langue', value: 'fr', url: 'http://localhost:3300' }]);
  for (const [adresse, titre] of [['/devenir-prestataire', 'Devenir prestataire'], ['/aide', 'Aide'], ['/categories', 'Tous les services']]) {
    await page.goto(adresse);
    await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible();
  }
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /');
  const plan = await (await request.get('/sitemap.xml')).text();
  expect(plan).toContain('/devenir-prestataire</loc>');
  expect(plan).toContain('/aide</loc>');
});
