import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';

/**
 * Composants du 08/10/2026 : suggestions de la recherche, carrousel de
 * l'accueil, galerie de la fiche, menu du compte et confirmations (toasts).
 */
test('recherche : une suggestion se choisit au clavier et lance la recherche', async ({ page }) => {
  await page.goto('/');
  const champ = page.getByRole('combobox');
  await champ.fill('coif');
  await expect(page.getByRole('option', { name: /Coiffeuse/ })).toBeVisible();
  await champ.press('ArrowDown');
  await champ.press('Enter');
  await expect(page).toHaveURL(/\/recherche\?q=Coiffeuse/);
});

test('accueil : le carrousel des prestataires populaires défile par ses flèches', async ({ page }) => {
  await page.goto('/');
  const bande = page.getByRole('region', { name: 'Prestataires populaires' });
  await expect(bande).toBeVisible();
  const avant = await bande.evaluate((b) => b.scrollLeft);
  await page.getByRole('button', { name: 'Suivants' }).click();
  await expect.poll(() => bande.evaluate((b) => b.scrollLeft)).toBeGreaterThan(avant);
});

test('fiche : la galerie ouvre la visionneuse', async ({ page }) => {
  const d = lire();
  const { data } = await service().from('prestataires').select('id, photos').eq('verifie', true).not('photos', 'eq', '{}').limit(1).maybeSingle();
  test.skip(!data, 'aucune fiche avec photo en local');
  await page.goto(`/prestataires/${data!.id}`);
  await page.getByRole('button', { name: /^Photo 1 sur/ }).click();
  await expect(page.getByRole('dialog', { name: /^Photo 1 sur/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(d).toBeTruthy();
});

test('menu du compte et confirmation d’un favori', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.client, `/prestataires/${d.fiche2}`);
  await page.getByRole('button', { name: /favoris/ }).click();
  await expect(page.getByRole('status').filter({ hasText: /favoris/ })).toBeVisible();

  const menu = page.getByRole('button', { name: /Mon compte/ });
  // À la souris, le menu s'ouvre sans prendre le focus ; au clavier, il le prend.
  await menu.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Mon compte' })).not.toBeFocused();
  await menu.click();
  await expect(page.getByRole('menu')).toBeHidden();
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Mon compte' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Notifications' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(menu).toBeFocused();
});

test('vignette absente : la carte affiche l’original', async ({ page }) => {
  // En production, les photos d'avant ANO-035 n'ont pas de vignette (400) ;
  // l'échec arrive souvent avant que React ne s'attache à la page.
  await page.route('**/fiches/*/vignettes/**', (r) => r.fulfill({ status: 400, body: '' }));
  await page.goto('/recherche');
  const image = page.locator('.couverture img').first();
  await expect(image).toHaveAttribute('src', /\/fiches\/[^/]+\/(?!vignettes)/);
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test('supervision : l’absence de clé Resend est signalée', async ({ page }) => {
  // En local, aucune clé dans Vault : aucun e-mail ne part, la page le dit.
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/supervision');
  await expect(page.getByRole('heading', { name: 'Envoi des e-mails' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Clé Resend absente' })).toBeVisible();
  await expect(page.getByText("select vault.create_secret('<clé>', 'resend_api_key');")).toBeVisible();
});

test('sonde de disponibilité : /api/sante dit l’état du site et de la base, sans donnée', async ({ request }) => {
  const r = await request.get('/api/sante', { headers: { 'User-Agent': 'curl/8.7.1' } });
  expect(r.status()).toBe(200);
  expect(r.headers()['cache-control']).toContain('no-store');
  const corps = await r.json();
  expect(corps).toMatchObject({ site: 'ok', base: 'ok' });
  expect(Object.keys(corps).sort()).toEqual(['base', 'ms', 'site']);
});
