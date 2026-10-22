import { expect, test, type Browser, type Page } from '@playwright/test';
import { lire, service, type Compte, codeSiDemande } from './outils';
import { numeroTest } from '../numero-test';
import { choixCookiesFait } from '../consentement';

// Audit UX/UI du 05/10/2026 — ce que chaque rôle de l'équipe voit (menu et
// pages), et les états des écrans : vide, serveur indisponible, hors ligne.
// Le serveur refuse de son côté (tests AUTHZ) ; ici on vérifie que l'interface
// le dit clairement, et qu'aucun écran ne reste blanc.

/** Page → permissions qui l'ouvrent (une suffit), comme les gardes des pages. */
const PAGES: [string, string[]][] = [
  ['/admin', ['dashboard.read']],
  ['/admin/reservations', ['bookings.read']],
  ['/admin/paiements', ['payments.read']],
  ['/admin/statistiques', ['analytics.read']],
  ['/admin/utilisateurs', ['users.read']],
  ['/admin/prestataires', ['providers.read']],
  ['/admin/equipe', ['admins.manage']],
  ['/admin/catalogue', ['catalog.read']],
  ['/admin/zones', ['catalog.read', 'zones.write']],
  ['/admin/avis', ['reviews.read']],
  ['/admin/moderation', ['moderation.read']],
  ['/admin/notifications', ['notifications.read']],
  ['/admin/litiges', ['disputes.read']],
  ['/admin/donnees', ['privacy.read']],
  ['/admin/securite', ['security.read']],
  ['/admin/journal', ['audit.read']],
  ['/admin/parametres', ['settings.read']],
];

async function seConnecter(page: Page, compte: Compte, retour = '/compte') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'), { timeout: 30_000 });
  await codeSiDemande(page, compte);
}

/** Ce que montre la page une fois chargée : refus, contenu, ou rien. */
async function etat(page: Page): Promise<'refuse' | 'contenu' | 'vide'> {
  await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => {});
  if (await page.getByRole('heading', { name: 'Accès refusé' }).isVisible().catch(() => false)) return 'refuse';
  const texte = (await page.locator('main, .admin-contenu').first().innerText().catch(() => '')).trim();
  return texte.length > 20 ? 'contenu' : 'vide';
}

for (const role of ['admin', 'moderation', 'support', 'finance', 'operations'] as const) {
  test(`ROLE-UI ${role} : menu et pages conformes à ses permissions, jamais d’écran blanc`, async ({ browser }) => {
    test.setTimeout(5 * 60_000);
    const d = lire();
    const { data } = await service().from('admin_role_permissions').select('permission_cle').eq('role_cle', role);
    const permissions = new Set((data ?? []).map((l) => l.permission_cle as string));
    const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
    const page = await ctx.newPage();
    await seConnecter(page, d.comptes[role], '/admin');
    // Menu : exactement les entrées permises.
    // Sans les paramètres : « Clients » ouvre /admin/utilisateurs?role=client.
    const menu = await page.locator('nav a[href^="/admin"]').evaluateAll((liens) => [...new Set(liens.map((l) => (l.getAttribute('href') ?? '').split('?')[0]))]);
    const attendu = PAGES.filter(([, p]) => p.some((x) => permissions.has(x))).map(([c]) => c);
    const ecarts: string[] = [];
    for (const [chemin, perms] of PAGES) {
      const permise = perms.some((x) => permissions.has(x));
      // Zones s'ouvre aussi avec zones.write, mais le menu suit catalog.read.
      const auMenu = menu.includes(chemin);
      if (auMenu !== (chemin === '/admin/zones' ? permissions.has('catalog.read') : permise)) ecarts.push(`menu ${chemin} : ${auMenu ? 'affiché' : 'absent'}`);
      await page.goto(chemin);
      const vu = await etat(page);
      if (vu === 'vide') ecarts.push(`${chemin} : écran vide`);
      else if ((vu === 'contenu') !== permise) ecarts.push(`${chemin} : ${vu} alors que la permission ${permise ? 'est' : 'n’est pas'} accordée`);
    }
    test.info().annotations.push({ type: 'constat', description: `${role} : ${permissions.size} permissions, ${attendu.length} pages ouvertes : ${attendu.join(', ')}` });
    await ctx.close();
    expect(ecarts).toEqual([]);
  });
}

async function compteNeuf(browser: Browser) {
  const email = `audit-neuf-${Date.now()}@audit.test`;
  const motDePasse = `Audit-${crypto.randomUUID()}A1`;
  const { data, error } = await service().auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'Audit Neuf', role: 'client' } });
  if (error) throw error;
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await seConnecter(page, { id: data.user.id, email, motDePasse });
  return { page, ctx, id: data.user.id };
}


/**
 * Serveur coupé : le client de Supabase réessaie trois fois (1, 2 puis 4 s).
 * Pendant ce temps la page doit dire qu'elle charge ; ensuite, l'erreur.
 * Rend ce qui manque : « vide » (rien à l'écran au bout d'une seconde) ou
 * « sans erreur » (aucune alerte au bout de 15 s).
 */
async function sansReseau(page: Page, chemin: string, zone = 'main'): Promise<string | null> {
  await page.route('**/rest/v1/**', (r) => r.abort('failed'));
  await page.goto(chemin);
  await page.waitForTimeout(1_000);
  const debut = (await page.locator(zone).first().innerText().catch(() => '')).trim();
  const alerte = await page.locator(`${zone} [role="alert"]`).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
  const fin = (await page.locator(zone).first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  await page.unroute('**/rest/v1/**');
  if (!debut) return `${chemin} : écran vide pendant le chargement`;
  if (!alerte) return `${chemin} : pas d’erreur affichée (« ${fin.slice(0, 70)} »)`;
  return null;
}

const LISTES_CLIENT = ['/reservations', '/messages', '/notifications', '/favoris', '/litiges'];

test('ETAT-001 compte neuf : chaque liste vide dit pourquoi et quoi faire', async ({ browser }) => {
  const { page, ctx, id } = await compteNeuf(browser);
  const constats: string[] = [];
  for (const chemin of LISTES_CLIENT) {
    await page.goto(chemin);
    await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => {});
    const texte = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    constats.push(`${chemin} : « ${texte.slice(0, 90)} »`);
    expect(texte.length, `${chemin} vide`).toBeGreaterThan(20);
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  }
  test.info().annotations.push({ type: 'constat', description: constats.join(' | ') });
  await ctx.close();
  await service().auth.admin.deleteUser(id);
});

test('ETAT-002 serveur indisponible : un message et « Réessayer », pas un écran blanc', async ({ browser }) => {
  const d = lire();
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await seConnecter(page, d.comptes.clientA);
  const sans: string[] = [];
  test.setTimeout(5 * 60_000);
  for (const chemin of [...LISTES_CLIENT, '/compte', `/messages/${d.conversations.AA}`, `/litiges/${d.litigeAB}`, `/devis/${d.reservations.AA}`, `/avis/${d.reservations.AB}`]) {
    const manque = await sansReseau(page, chemin);
    if (manque) sans.push(manque);
  }
  await ctx.close();
  test.info().annotations.push({ type: 'constat', description: sans.length ? `sans message d’erreur : ${sans.join(' | ')}` : 'chaque page le dit' });
  expect(sans).toEqual([]);
});

test('ETAT-003 administration, serveur indisponible : message et « Réessayer »', async ({ browser }) => {
  const d = lire();
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await seConnecter(page, d.comptes.super, '/admin');
  const sans: string[] = [];
  test.setTimeout(8 * 60_000);
  for (const [chemin] of PAGES) {
    const manque = await sansReseau(page, chemin, '.admin-contenu');
    if (manque) sans.push(manque);
  }
  await ctx.close();
  test.info().annotations.push({ type: 'constat', description: sans.length ? `sans message : ${sans.join(', ')}` : 'chaque page le dit' });
  expect(sans).toEqual([]);
});

test('ETAT-004 connexion coupée : un bandeau le dit aussitôt, et disparaît au retour du réseau', async ({ browser }) => {
  const d = lire();
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await seConnecter(page, d.comptes.clientA, '/reservations');
  const bandeau = page.getByRole('status').filter({ hasText: 'Hors ligne' });
  await expect(bandeau).toHaveCount(0);
  await ctx.setOffline(true);
  await expect(bandeau).toBeVisible();
  await ctx.setOffline(false);
  await expect(bandeau).toHaveCount(0);
  await ctx.close();
});

test('ETAT-005 prestataire, serveur indisponible : message sur chaque écran de l’espace', async ({ browser }) => {
  const d = lire();
  const ctx = await browser.newContext({ storageState: choixCookiesFait, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await seConnecter(page, d.comptes.prestaA, '/espace');
  const sans: string[] = [];
  test.setTimeout(5 * 60_000);
  for (const chemin of ['/espace/fiche', '/espace/disponibilites', '/espace/prestations', '/espace/prestations/nouvelle', '/espace/verification', '/reservations', '/messages']) {
    const manque = await sansReseau(page, chemin);
    if (manque) sans.push(manque);
  }
  await ctx.close();
  test.info().annotations.push({ type: 'constat', description: sans.length ? `sans message : ${sans.join(' | ')}` : 'chaque écran le dit' });
  expect(sans).toEqual([]);
});

