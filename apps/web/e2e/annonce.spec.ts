import { expect, test, type Browser } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';
import { choixCookiesFait } from './consentement';

/**
 * Annonce de la version 0.5 des textes (docs/legal/annonce-0.5.md), sur la base LOCALE.
 * Le brouillon local est publié le temps du test (colonne `publiee_le`, sans notification ni
 * envoi), puis remis en brouillon. Présentée, fermée et acceptée restent trois choses : rien
 * ici n'écrit la version acceptée d'un compte.
 */
const VERSION = '0.5';
const s = service();

const presentation = async (profil: string) =>
  (await s.from('annonces_presentations').select('presentee_le, canal_presentation, fermee_le, canal_fermeture').eq('profil_id', profil).eq('version', VERSION).maybeSingle()).data;
const conditions = async (profil: string) =>
  (await s.from('profils').select('conditions_version, conditions_acceptees_le').eq('id', profil).single()).data;

async function nouveauContexte(browser: Browser) {
  return browser.newContext({ storageState: choixCookiesFait });
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  // État de départ posé ici : sans date d'effet, publiée (la base locale peut garder un essai précédent).
  const { error } = await s.from('annonces_conditions').update({ publiee_le: new Date().toISOString(), delai_jours: null, date_effet: null }).eq('version', VERSION);
  if (error) throw error;
});

test.afterAll(async () => {
  // Retour au brouillon : la base locale partagée reste comme avant le test.
  await s.from('annonces_conditions').update({ publiee_le: null, delai_jours: null }).eq('version', VERSION);
});

test('client : présentée sur deux appareils, une seule première présentation ; fermée, elle disparaît partout', async ({ page, browser }) => {
  const d = lire();
  const client = d.comptes.client;
  const avant = await conditions(client.id);

  await seConnecter(page, client, '/');
  const bandeau = page.locator('.annonce-conditions');
  await expect(bandeau).toBeVisible();
  await expect(bandeau.getByRole('heading', { name: 'Nos conditions évoluent' })).toBeVisible();
  await expect(bandeau).toContainText('la date d’entrée en vigueur pour votre compte vous sera communiquée');
  await expect(bandeau.getByRole('link', { name: 'Conditions' })).toHaveAttribute('href', /^\/conditions(\?|$)/);
  await expect(bandeau.getByRole('link', { name: 'Version précédente : 0.4' })).toHaveAttribute('href', /^\/conditions\/0\.4(\?|$)/);
  await expect.poll(async () => (await presentation(client.id))?.canal_presentation).toBe('site');
  const premiere = (await presentation(client.id))!.presentee_le;

  // Un deuxième appareil : l'annonce s'y montre aussi, la première présentation ne bouge pas.
  const autre = await nouveauContexte(browser);
  const page2 = await autre.newPage();
  await seConnecter(page2, client, '/recherche');
  await expect(page2.locator('.annonce-conditions')).toBeVisible();
  expect((await presentation(client.id))!.presentee_le).toBe(premiere);
  expect((await presentation(client.id))!.fermee_le).toBeNull();

  // Fermée sur le premier : elle disparaît, et ne revient pas sur le second au rechargement.
  await bandeau.getByRole('button', { name: 'Fermer' }).click();
  await expect(bandeau).toHaveCount(0);
  await expect.poll(async () => (await presentation(client.id))?.canal_fermeture).toBe('site');
  await page2.reload();
  await expect(page2.locator('.annonce-conditions')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.annonce-conditions')).toHaveCount(0);
  await autre.close();

  // Fermer n'est pas accepter.
  expect(await conditions(client.id)).toEqual(avant);
});

test('prestataire en anglais : texte et date en anglais ; fermée hors ligne, notée au retour du réseau', async ({ page, baseURL }) => {
  const d = lire();
  const presta = d.comptes.presta2;
  const avant = await conditions(presta.id);
  // Arbitrage supposé : 15 jours depuis la première présentation.
  await s.from('annonces_conditions').update({ delai_jours: 15 }).eq('version', VERSION);
  await seConnecter(page, presta, '/espace');
  await page.context().addCookies([{ name: 'langue', value: 'en', url: baseURL! }]);
  await page.reload();
  const bandeau = page.locator('.annonce-conditions');
  await expect(bandeau.getByRole('heading', { name: 'Our terms are changing' })).toBeVisible();
  await expect(bandeau).toContainText(/Version 0\.5, effective for your account on .*\d{4}\./);
  await expect(bandeau.getByRole('link', { name: 'Terms' })).toBeVisible();
  await expect.poll(async () => (await presentation(presta.id))?.canal_presentation).toBe('site');

  await page.context().setOffline(true);
  await bandeau.getByRole('button', { name: 'Close' }).click();
  await expect(bandeau).toHaveCount(0);
  // Hors ligne, rien n'arrive au serveur.
  await page.waitForTimeout(1_000);
  expect((await presentation(presta.id))!.fermee_le).toBeNull();
  await page.context().setOffline(false);
  await expect.poll(async () => (await presentation(presta.id))?.fermee_le, { timeout: 15_000 }).not.toBeNull();

  expect(await conditions(presta.id)).toEqual(avant);
});

test('onglet masqué : rien n’est noté avant que la page soit visible ; délai relatif annoncé sans date jusque-là', async ({ page }) => {
  const d = lire();
  const compte = d.comptes.presta;
  // Délai relatif (15 jours depuis la première présentation) : pas de date tant qu'elle n'est pas enregistrée.
  await s.from('annonces_conditions').update({ delai_jours: 15 }).eq('version', VERSION);
  try {
    // La page croit être en arrière-plan tant que le test ne dit pas le contraire.
    await page.addInitScript(() => {
      const w = window as unknown as { __visible?: boolean };
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (w.__visible ? 'visible' : 'hidden') });
    });
    await seConnecter(page, compte, '/recherche');
    await expect(page.locator('.annonce-conditions')).toBeVisible();
    await expect(page.locator('.annonce-conditions-date')).toHaveText(
      'Version 0.5, en vigueur pour votre compte 15 jours après la première présentation de cette annonce.',
    );
    await page.waitForTimeout(1_500);
    expect(await presentation(compte.id)).toBeNull();
    await page.evaluate(() => {
      (window as unknown as { __visible?: boolean }).__visible = true;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(async () => (await presentation(compte.id))?.canal_presentation).toBe('site');
    // Présentation enregistrée : la date rendue par le serveur (jour de Dakar, UTC+0, + 15) remplace le délai.
    const jour = new Date((await presentation(compte.id))!.presentee_le);
    const effet = new Date(Date.UTC(jour.getUTCFullYear(), jour.getUTCMonth(), jour.getUTCDate() + 15, 12));
    const attendu = effet.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    await expect(page.locator('.annonce-conditions-date')).toHaveText(`Version 0.5, en vigueur pour votre compte le ${attendu}.`);
  } finally {
    await s.from('annonces_conditions').update({ delai_jours: null }).eq('version', VERSION);
  }
});

test('un compte inscrit en 0.5 ne voit aucune annonce', async ({ page }) => {
  const compte = { email: `annonce-05-${Date.now()}@audit.test`, motDePasse: `Annonce-${Date.now()}A1` };
  const { data, error } = await s.auth.admin.createUser({
    email: compte.email,
    password: compte.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Annonce 05', role: 'client', conditions: VERSION },
  });
  if (error) throw error;
  try {
    expect((await conditions(data.user.id))?.conditions_version).toBe(VERSION);
    await seConnecter(page, compte, '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.annonce-conditions')).toHaveCount(0);
    expect(await presentation(data.user.id)).toBeNull();
  } finally {
    await s.auth.admin.deleteUser(data.user.id);
  }
});

test('version 0.4 consultable pendant la transition, sans passer pour la version applicable', async ({ page }) => {
  // Depuis la version applicable, chaque texte mène à sa version précédente.
  for (const texte of ['conditions', 'confidentialite', 'mentions-legales']) {
    await page.goto(`/${texte}`);
    await page.getByRole('link', { name: 'Version précédente : 0.4' }).click();
    await expect(page).toHaveURL(new RegExp(`/${texte}/0\\.4$`));
    const note = page.getByRole('note');
    await expect(note).toContainText('Version précédente 0.4 du 27 octobre 2026, consultable pendant la transition');
    await expect(note.getByRole('link', { name: 'Lire la version 0.5' })).toHaveAttribute('href', `/${texte}`);
    // Ce que lit un moteur : le HTML servi (après une navigation côté client, le site de
    // développement garde un instant la balise robots de la page précédente à côté de la nouvelle).
    const html = await (await page.request.get(`/${texte}/0.4`)).text();
    const robots = [...html.matchAll(/<meta name="robots" content="([^"]*)"/g)].map((m) => m[1]);
    expect(robots.length).toBeGreaterThan(0);
    for (const r of robots) expect(r).toMatch(/noindex/);
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="[^"]*/${texte}"`));
  }
  // Une archive ne renvoie pas vers la version suivante.
  await page.goto('/conditions/0.4');
  await expect(page.locator('article a[href="/confidentialite"]')).toHaveCount(0);
  await expect(page.locator('article a[href="/confidentialite/0.4"]').first()).toBeVisible();
  // Le texte réellement publié sous 0.4 (revue Codex R33-2) : la correction de l'hébergeur écrite
  // ensuite, jamais publiée sous ce numéro, n'y est pas.
  for (const texte of ['mentions-legales', 'confidentialite']) {
    await page.goto(`/${texte}/0.4`);
    await expect(page.locator('article')).toContainText('Vercel Inc.');
    await expect(page.locator('article')).not.toContainText('Netlify');
  }
  // Une version inconnue n'existe pas ; le détail des cookies n'a pas de version précédente.
  for (const adresse of ['/conditions/9.9', '/cookies/0.4']) expect((await page.request.get(adresse)).status()).toBe(404);
});

test('visiteur sans compte : aucune annonce', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.annonce-conditions')).toHaveCount(0);
});
