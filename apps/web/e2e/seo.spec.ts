import { expect, test, type Page } from '@playwright/test';
import { lire, service } from './local';

/**
 * Référencement (08/10/2026) : chaque page publique a son titre, sa description,
 * son adresse canonique, ses versions de langue, un seul H1 et des données
 * structurées lisibles ; les pages privées, formulaires et recherches ne sont
 * jamais indexables ; le plan du site ne liste que des pages publiques.
 * En local, le référencement est fermé (INDEXATION) : toutes les pages sont en
 * noindex, ce que le test vérifie aussi.
 */
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

async function balises(page: Page) {
  return page.evaluate(() => ({
    titre: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
    canonique: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
    langues: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute('hreflang')),
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
    h1: document.querySelectorAll('h1').length,
    lang: document.documentElement.lang,
    jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
      (s) => (JSON.parse(s.textContent ?? '{}')['@graph'] ?? []) as { '@type': string }[],
    ),
  }));
}

test('pages publiques : titre, description, canonique, langues, H1, données structurées', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'langue', value: 'fr', url: baseURL! }]);
  // Une fiche publique à cet instant (un autre test peut en suspendre une) : son
  // ancienne adresse (identifiant) mène à son adresse lisible.
  const { data: publiques } = await service().rpc('seo_fiches');
  const { data: cible } = await service().from('prestataires').select('id, slug').eq('slug', publiques![0].slug).single();
  await page.goto(`/prestataires/${cible!.id}`);
  await expect(page).toHaveURL(new RegExp(`/prestataires/${cible!.slug}$`));
  const fiche = `/prestataires/${cible!.slug}`;

  const pages: [string, string, string[]][] = [
    ['/', 'fr', ['Organization', 'WebSite']],
    ['/en', 'en', ['Organization', 'WebSite']],
    ['/services', 'fr', ['BreadcrumbList']],
    ['/services/beaute-bien-etre', 'fr', ['CollectionPage', 'BreadcrumbList']],
    ['/en/services/hairdresser', 'en', ['CollectionPage', 'BreadcrumbList']],
    ['/dakar', 'fr', ['CollectionPage', 'BreadcrumbList']],
    ['/dakar/coiffeuse', 'fr', ['CollectionPage', 'BreadcrumbList']],
    ['/aide', 'fr', ['FAQPage']],
    [fiche, 'fr', ['LocalBusiness', 'BreadcrumbList']],
    [`/en${fiche}`, 'en', ['LocalBusiness', 'BreadcrumbList']],
  ];
  const titres = new Set<string>();
  for (const [adresse, langue, types] of pages) {
    // Chaque contrôle SEO est indépendant du choix retenu par la page précédente.
    // La persistance de ce choix est vérifiée dans langues-visiteur.spec.ts.
    await context.addCookies([{ name: 'langue', value: langue, url: baseURL! }]);
    await page.goto(adresse);
    const b = await balises(page);
    expect(b.lang, adresse).toBe(langue);
    expect(b.h1, adresse).toBe(1);
    expect(b.titre.length, adresse).toBeLessThanOrEqual(80);
    expect(b.description.length, adresse).toBeGreaterThan(50);
    expect(b.description.length, adresse).toBeLessThanOrEqual(160);
    expect(b.canonique, adresse).toBe(`https://prestakonnect.com${adresse === '/' ? '' : adresse}`);
    expect(b.langues, adresse).toEqual(['fr', 'en', 'x-default']);
    expect(b.robots, adresse).toContain('noindex'); // référencement fermé en local
    for (const t of types) expect(b.jsonld.map((x) => x['@type']), adresse).toContain(t);
    expect(titres.has(b.titre), `titre en double : ${b.titre}`).toBe(false);
    titres.add(b.titre);
  }
});

test('adresses : slugs de l’autre langue, ancienne adresse du catalogue, région inconnue', async ({ page, request }) => {
  await page.goto('/services/hairdresser');
  await expect(page).toHaveURL(/\/services\/coiffeuse$/);
  await page.goto('/en/services/coiffeuse');
  await expect(page).toHaveURL(/\/en\/services\/hairdresser$/);
  await page.goto('/categories');
  await expect(page).toHaveURL(/\/services$/);
  expect((await request.get('/pas-une-region')).status()).toBe(404);
  expect((await request.get('/dakar/pas-un-metier')).status()).toBe(404);
});

test('langue : un navigateur anglais passe sur /en, jamais un moteur de recherche', async ({ request }) => {
  const navigateur = await request.get('/dakar', { headers: { 'Accept-Language': 'en-US,en;q=0.9' }, maxRedirects: 0 });
  expect(navigateur.status()).toBe(307);
  expect(navigateur.headers()['location']).toMatch(/\/en\/dakar$/);
  const moteur = await request.get('/dakar', { headers: { 'Accept-Language': 'en-US', 'User-Agent': GOOGLEBOT }, maxRedirects: 0 });
  expect(moteur.status()).toBe(200);
  const choix = await request.get('/dakar', { headers: { 'Accept-Language': 'en-US', Cookie: 'langue=fr' }, maxRedirects: 0 });
  expect(choix.status()).toBe(200);
});

test('pages privées, formulaires et recherche : jamais indexables', async ({ page }) => {
  const d = lire();
  for (const adresse of ['/connexion', '/inscription', '/mot-de-passe-oublie', '/recherche', '/recherche?q=coiffure&tri=note', `/prestataires/${d.fiche}/reserver`, '/compte']) {
    await page.goto(adresse);
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots, adresse).toContain('noindex');
  }
});

test('plan du site : seulement des pages publiques, qui répondent', async ({ request }) => {
  const plan = await (await request.get('/sitemap.xml')).text();
  const adresses = [...plan.matchAll(/<loc>https:\/\/prestakonnect\.com([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
  expect(adresses).toContain('/services');
  expect(adresses.some((a) => a.startsWith('/prestataires/'))).toBe(true);
  for (const interdit of ['/recherche', '/connexion', '/compte', '/admin', '/messages', '/reservations', '/espace', '/categories'])
    expect(adresses.some((a) => a === interdit || a.startsWith(`${interdit}/`)), interdit).toBe(false);
  expect(plan).toContain('hreflang="en"');
  for (const a of adresses) {
    const r = await request.get(a, { maxRedirects: 0, headers: { 'User-Agent': GOOGLEBOT } });
    expect(r.status(), a).toBe(200);
  }
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /');
});

test('@mobile page de service lisible sur téléphone', async ({ page }) => {
  await page.goto('/services/beaute-bien-etre');
  await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

/** Catalogue (05/11/2026) : un métier pourvu est un lien de 44 px avec son nombre ; les autres sont nommés sans promesse. */
test('catalogue : métiers pourvus en liens, métiers vides en clair', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'langue', value: 'fr', url: baseURL! }]);
  await page.goto('/services');
  const liens = page.locator('.grille a.puce');
  expect(await liens.count()).toBeGreaterThan(0);
  const premier = liens.first();
  expect((await premier.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(premier).toHaveAccessibleName(/, \d+ prestataires? vérifiés?$/);
  await expect(page.locator('.grille span.puce')).toHaveCount(0);
  await expect(page.locator('[title="bientôt"]')).toHaveCount(0);
  const vide = page.locator('.metiers-vides').first();
  if (await vide.count()) {
    await expect(vide).toContainText('Aucun prestataire vérifié actuellement : ');
    await expect(vide).not.toContainText(/bientôt/i);
  }
  await page.goto('/en/services');
  await expect(page.locator('.grille a.puce').first()).toHaveAccessibleName(/, \d+ verified providers?$/);
});
