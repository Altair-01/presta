import { expect, test, type Page } from '@playwright/test';
import { connecte, lire, rest, rpc, type Compte, codeSiDemande } from './outils';

// Phase 13 — performance : chargement des pages (site en mode production, base
// locale), sur réseau local puis bridé comme une 4G lente, et latence des
// requêtes de l'API (P50, P95, P99). Seuils : « bons » Web Vitals de Google
// (LCP ≤ 2,5 s, CLS ≤ 0,1) ; P95 de l'API ≤ 300 ms en local.

type Mesure = { chemin: string; reseau: string; ttfb: number; lcp: number; cls: number; charge: number; octets: number; js: number; requetes: number };
const mesures: Mesure[] = [];

/** 4G lente : 150 ms de latence, 1,6 Mbit/s descendant, 750 kbit/s montant. */
const LENTE = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };

async function mesurer(page: Page, chemin: string, reseau: 'local' | '4G lente'): Promise<Mesure> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (reseau === '4G lente') await cdp.send('Network.emulateNetworkConditions', LENTE);
  await page.goto(chemin, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => {
    const w = window as unknown as { __lcp?: number; __cls?: number };
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const ressources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      ttfb: nav.responseStart,
      lcp: w.__lcp ?? 0,
      cls: w.__cls ?? 0,
      charge: nav.loadEventEnd,
      octets: nav.transferSize + ressources.reduce((s, r) => s + r.transferSize, 0),
      js: ressources.filter((r) => r.name.endsWith('.js') || r.initiatorType === 'script').reduce((s, r) => s + r.transferSize, 0),
      requetes: ressources.length + 1,
    };
  });
  await cdp.detach();
  const mesure = { chemin, reseau, ...m };
  mesures.push(mesure);
  return mesure;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp?: number; __cls?: number };
    w.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls! += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
});

test.afterAll(() => {
  const ko = (n: number) => `${Math.round(n / 1024)} Ko`;
  const lignes = mesures.map((m) => `${m.chemin} [${m.reseau}] TTFB ${Math.round(m.ttfb)} ms, LCP ${Math.round(m.lcp)} ms, CLS ${m.cls.toFixed(3)}, chargé ${Math.round(m.charge)} ms, ${ko(m.octets)} dont JS ${ko(m.js)}, ${m.requetes} requêtes`);
  console.log(lignes.join('\n'));
});

async function seConnecter(page: Page, compte: Compte, retour: string) {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'));
  await codeSiDemande(page, compte);
}

for (const reseau of ['local', '4G lente'] as const) {
  test(`PERF-001 pages publiques (${reseau}) : LCP, CLS, poids`, async ({ page }) => {
    test.setTimeout(240_000);
    const d = lire();
    for (const chemin of ['/', '/recherche', '/categories', `/prestataires/${d.fiches.A}`, '/connexion', '/devenir-prestataire']) {
      const m = await mesurer(page, chemin, reseau);
      test.info().annotations.push({ type: 'constat', description: `${chemin} [${reseau}] LCP ${Math.round(m.lcp)} ms, CLS ${m.cls.toFixed(3)}, ${Math.round(m.octets / 1024)} Ko (JS ${Math.round(m.js / 1024)} Ko), ${m.requetes} requêtes` });
      expect(m.cls, `${chemin} : décalages de mise en page`).toBeLessThanOrEqual(0.1);
      if (reseau === 'local') expect(m.lcp, `${chemin} : LCP`).toBeLessThanOrEqual(2500);
    }
  });
}

test('PERF-002 pages connectées (local) : client et administration', async ({ page }) => {
  test.setTimeout(180_000);
  const d = lire();
  await seConnecter(page, d.comptes.clientA, '/compte');
  for (const chemin of ['/compte', '/reservations', '/messages', `/messages/${d.conversations.AA}`, '/notifications']) {
    const m = await mesurer(page, chemin, 'local');
    test.info().annotations.push({ type: 'constat', description: `${chemin} LCP ${Math.round(m.lcp)} ms, CLS ${m.cls.toFixed(3)}, ${Math.round(m.octets / 1024)} Ko` });
    expect(m.lcp, chemin).toBeLessThanOrEqual(2500);
    expect(m.cls, `${chemin} : décalages de mise en page`).toBeLessThanOrEqual(0.1);
  }
  await page.context().clearCookies();
  await seConnecter(page, d.comptes.super, '/admin');
  for (const chemin of ['/admin', '/admin/reservations', '/admin/prestataires', '/admin/statistiques']) {
    const m = await mesurer(page, chemin, 'local');
    test.info().annotations.push({ type: 'constat', description: `${chemin} LCP ${Math.round(m.lcp)} ms, ${Math.round(m.octets / 1024)} Ko` });
    expect(m.lcp, chemin).toBeLessThanOrEqual(2500);
  }
});

/** Percentiles d'une série de durées (ms). */
const centile = (t: number[], p: number) => [...t].sort((a, b) => a - b)[Math.min(t.length - 1, Math.ceil((p / 100) * t.length) - 1)];

test('PERF-003 latence de l’API : P50, P95, P99 sur 200 appels', async () => {
  test.setTimeout(300_000);
  const d = lire();
  const jeton = (await connecte(d.comptes.clientA)).session.access_token;
  const jetonSuper = (await connecte(d.comptes.super)).session.access_token;
  const appels: [string, () => Promise<unknown>][] = [
    ['recherche (visiteur)', () => rpc('rechercher_prestataires', { terme: 'photo', limite: 20 })],
    ['catégories (visiteur)', () => rest('categories?select=*,prestataires(count)&order=sort_order.asc')],
    ['fiche (visiteur)', () => rest(`prestataires?select=*&id=eq.${d.fiches.A}`)],
    ['mes réservations', () => rpc('mes_reservations', {}, jeton)],
    ['mes conversations', () => rpc('mes_conversations', {}, jeton)],
    ['fil de messages', () => rest(`messages?select=*&conversation_id=eq.${d.conversations.AA}&order=created_at.asc`, { jeton })],
    ['notifications', () => rest('notifications?select=*&order=created_at.desc&limit=100', { jeton })],
    ['tableau de bord admin', () => rpc('admin_moi', {}, jetonSuper)],
  ];
  const lignes: string[] = [];
  for (const [nom, appel] of appels) {
    for (let i = 0; i < 5; i++) await appel();
    const durees: number[] = [];
    for (let i = 0; i < 200; i++) {
      const debut = performance.now();
      await appel();
      durees.push(performance.now() - debut);
    }
    const [p50, p95, p99] = [50, 95, 99].map((p) => Math.round(centile(durees, p)));
    lignes.push(`${nom} : P50 ${p50} ms, P95 ${p95} ms, P99 ${p99} ms`);
    expect(p95, `${nom} : P95`).toBeLessThanOrEqual(300);
  }
  test.info().annotations.push({ type: 'constat', description: lignes.join(' ; ') });
});

test('PERF-004 montée en charge : 50 recherches simultanées', async () => {
  const debut = performance.now();
  const reponses = await Promise.all(Array.from({ length: 50 }, (_, i) => {
    const t0 = performance.now();
    return rpc('rechercher_prestataires', { terme: ['photo', 'coiffure', 'traiteur', 'dj', 'deco'][i % 5], limite: 20 }).then((r) => ({ statut: r.statut, ms: performance.now() - t0 }));
  }));
  const total = Math.round(performance.now() - debut);
  const durees = reponses.map((r) => r.ms);
  const erreurs = reponses.filter((r) => r.statut >= 400).length;
  test.info().annotations.push({ type: 'constat', description: `50 recherches simultanées en ${total} ms ; P95 ${Math.round(centile(durees, 95))} ms ; erreurs ${erreurs}` });
  expect(erreurs).toBe(0);
});
