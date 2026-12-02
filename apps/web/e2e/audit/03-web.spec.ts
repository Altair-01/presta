import { expect, test, type Page } from '@playwright/test';
import { lire, service, type Compte, codeSiDemande, vieillirConnexion } from './outils';
import { envoyerConnexion } from '../aides';

// Phase 3 — tests fonctionnels du site, en mode production, sur la base locale.
// Chaque test porte l'identifiant de la matrice (docs/audit/2026-10-01).

async function seConnecter(page: Page, compte: Compte, retour = '/') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await envoyerConnexion(page, compte, new RegExp(retour === '/' ? '/$' : retour.replace(/[/?]/g, '\\$&')));
  await codeSiDemande(page, compte);
}

/** Rien de technique ne doit fuiter dans une page d'erreur. */
async function sansDetailTechnique(page: Page) {
  const html = await page.content();
  expect(html).not.toMatch(/node_modules|at [A-Za-z]+ \(|\.tsx?:\d+|PGRST|postgres|stack/i);
}

test('WEB-001 page inexistante : 404 du site, sans détail technique', async ({ page }) => {
  const r = await page.goto('/page-qui-n-existe-pas');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Cette page n’existe pas.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Rechercher un prestataire' })).toBeVisible();
  await expect(page.locator('footer')).toBeVisible();
  await sansDetailTechnique(page);
});

test('WEB-002 fiche inexistante : 404', async ({ page }) => {
  const r = await page.goto('/prestataires/00000000-0000-4000-8000-000000000000');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Cette page n’existe pas.' })).toBeVisible();
  await sansDetailTechnique(page);
});

test('WEB-003 identifiants mal formés : jamais d’erreur serveur', async ({ page }) => {
  for (const chemin of ['/prestataires/abc', "/prestataires/1'or'1'='1", '/prestataires/%00', '/messages/abc', '/avis/abc', '/devis/abc', '/litiges/abc', '/admin/reservations/abc']) {
    const r = await page.goto(chemin);
    expect(r?.status(), chemin).toBeLessThan(500);
    await sansDetailTechnique(page);
  }
});

test('WEB-004 pages privées hors session : renvoi vers la connexion, retour conservé', async ({ page }) => {
  const d = lire();
  for (const chemin of ['/compte', '/messages', '/reservations', '/favoris', '/notifications', '/espace', '/admin', `/devis/${d.reservations.AA}`, `/avis/${d.reservations.AB}`, '/litiges']) {
    await page.goto(chemin);
    await expect(page, chemin).toHaveURL(/\/connexion\?/);
    expect(new URL(page.url()).searchParams.get('retour'), chemin).toBe(chemin);
  }
});

test('WEB-005 mauvais rôle : un client n’ouvre ni l’espace prestataire ni l’administration', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA);
  await page.goto('/espace');
  await expect(page).toHaveURL(/\/devenir-prestataire/);
  await page.goto('/admin');
  await expect(page.getByText('Accès refusé')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('WEB-006 mauvais rôle : un prestataire n’ouvre pas l’administration', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.prestaA);
  await page.goto('/admin/utilisateurs');
  await expect(page.getByText('Accès refusé')).toBeVisible();
  await expect(page.getByText(d.comptes.clientA.email)).toHaveCount(0);
});

test('WEB-007 rôle d’équipe sans la permission : Finance n’ouvre pas la modération', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.finance, '/admin');
  await page.goto('/admin/moderation');
  await expect(page.getByText(/Accès refusé|pas accès|Permission/i).first()).toBeVisible();
});

test('WEB-008 connexion : même message pour un mauvais mot de passe et une adresse inconnue', async ({ page }) => {
  const d = lire();
  const essai = async (email: string) => {
    await page.goto('/connexion');
    await page.getByPlaceholder('vous@exemple.sn').fill(email);
    await page.getByPlaceholder('Votre mot de passe').fill('Mauvais-mot-de-passe-1');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    const message = page.getByText('E-mail ou mot de passe incorrect.');
    await expect(message).toBeVisible();
    return message.textContent();
  };
  expect(await essai(d.comptes.clientA.email)).toBe(await essai(`personne-${d.suffixe}@audit.test`));
});

test('WEB-009 inscription : saisies invalides refusées, aucun compte créé', async ({ page }) => {
  const d = lire();
  const email = `invalide-${d.suffixe}@audit.test`;
  await page.goto('/inscription');
  await page.getByRole('button', { name: /Créer mon compte|Créer un compte|S’inscrire/ }).last().click();
  await expect(page.getByText(/requis|obligatoire|Indiquez|Saisissez/i).first()).toBeVisible();
  await page.getByPlaceholder('Aïssatou Diop').fill('x'.repeat(121));
  await page.getByPlaceholder('vous@exemple.sn').fill('pas-une-adresse');
  await page.locator('input[name=password]').fill('court');
  await page.getByRole('button', { name: /Créer mon compte|Créer un compte|S’inscrire/ }).last().click();
  await expect(page).toHaveURL(/\/inscription/);
  await page.getByPlaceholder('vous@exemple.sn').fill(email);
  await page.getByRole('button', { name: /Créer mon compte|Créer un compte|S’inscrire/ }).last().click();
  await expect(page).toHaveURL(/\/inscription/);
  const { data } = await service().auth.admin.listUsers({ perPage: 1000 });
  expect(data.users.some((u) => u.email === email)).toBe(false);
});

test('WEB-010 double clic sur Envoyer : un seul message', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA, `/messages/${d.conversations.AA}`);
  const texte = `Double clic ${Date.now()}`;
  await page.getByRole('textbox', { name: 'Message' }).fill(texte);
  await page.getByRole('button', { name: 'Envoyer' }).dblclick();
  await expect(page.getByText(texte)).toHaveCount(1);
  await page.waitForTimeout(1500);
  const { count } = await service().from('messages').select('id', { count: 'exact', head: true }).eq('contenu', texte);
  expect(count).toBe(1);
});

test('WEB-011 retour arrière après déconnexion : rien de privé ne réapparaît', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA, '/reservations');
  await expect(page.getByText(`Audit A ${d.suffixe}`).first()).toBeVisible();
  await page.goto('/compte');
  await page.getByRole('button', { name: 'Se déconnecter', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  // Un retour peut être interrompu par la redirection d'une page réservée (net::ERR_ABORTED) : ce
  // n'est pas un échec, c'est le site qui refuse la page. Ce qui compte est vérifié ensuite.
  for (let i = 0; i < 2; i++) {
    await page.goBack().catch((e: Error) => {
      if (!/ERR_ABORTED|frame was detached/.test(e.message)) throw e;
    });
    await page.waitForLoadState();
  }
  await expect(page.getByText(`Audit A ${d.suffixe}`)).toHaveCount(0);
});

test('WEB-012 deux onglets : la déconnexion dans l’un vaut pour l’autre', async ({ context }) => {
  const d = lire();
  const un = await context.newPage();
  await seConnecter(un, d.comptes.clientB, '/messages');
  const deux = await context.newPage();
  await deux.goto('/messages');
  await expect(deux).toHaveURL(/\/messages/);
  await un.goto('/compte');
  await un.getByRole('button', { name: 'Se déconnecter', exact: true }).click();
  await expect(un).toHaveURL(/\/$/);
  await deux.goto('/messages');
  await expect(deux).toHaveURL(/\/connexion/);
});

test('WEB-013 inactivité dépassée : la session est fermée côté serveur', async ({ page, context }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientB, '/reservations');
  // L'inactivité ne remonte pas avant la connexion (PK-02) : la connexion recule d'abord.
  await vieillirConnexion(context, '3 hours');
  // L'heure de la dernière activité recule de deux heures (limite : une heure).
  const cookies = await context.cookies();
  const activite = cookies.find((c) => c.name === 'presta-activite');
  expect(activite, 'cookie d’activité').toBeTruthy();
  await context.addCookies([{ ...activite!, value: String(Math.floor(Date.now() / 1000) - 7200) }]);
  await page.goto('/reservations');
  await expect(page).toHaveURL(/\/connexion\?.*raison=inactivite/);
  // Et la session ne revient pas en rechargeant.
  await page.goto('/compte');
  await expect(page).toHaveURL(/\/connexion/);
});

test('WEB-014 réseau lent : un état de chargement, puis le contenu', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA, '/compte');
  await page.route('**/rest/v1/rpc/mes_conversations**', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto('/messages');
  await expect(page.locator('[aria-busy="true"], [role="progressbar"], .chargement').first()).toBeVisible();
  await expect(page.getByText(`Audit A ${d.suffixe}`).first()).toBeVisible({ timeout: 15_000 });
});

test('WEB-015 perte de réseau pendant l’envoi : message d’erreur, puis envoi au retour du réseau', async ({ page, context }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA, `/messages/${d.conversations.AA}`);
  const texte = `Hors ligne ${Date.now()}`;
  const champ = page.getByRole('textbox', { name: 'Message' });
  const envoyer = page.getByRole('button', { name: 'Envoyer', exact: true });
  await champ.fill(texte);
  await context.setOffline(true);
  try {
    await envoyer.click();
    // Le bandeau « hors ligne » est immédiat : il ne prouve pas l'échec de l'envoi.
    // Garder le réseau coupé jusqu'au résultat de cette requête évite un premier envoi réussi
    // pendant que le test croit préparer une seconde tentative.
    await expect(page.getByText('Message non envoyé. Vérifiez votre connexion.', { exact: true })).toBeVisible();
    await expect(champ).toHaveValue(texte);
    await expect(envoyer).toBeEnabled();
  } finally {
    await context.setOffline(false);
  }
  await envoyer.click();
  await expect.poll(async () => (await service().from('messages').select('id', { count: 'exact', head: true }).eq('contenu', texte)).count).toBe(1);
});

test('WEB-016 erreur du serveur : la page le dit au lieu de rester vide', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.clientA, '/compte');
  await page.route('**/rest/v1/rpc/mes_reservations**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur simulée"}' }));
  await page.goto('/reservations');
  await expect(page.getByText(/erreur|impossible|réessayez|connexion/i).first()).toBeVisible();
  await sansDetailTechnique(page);
});

test('WEB-017 recherche avec des données extrêmes : pas d’erreur', async ({ page }) => {
  for (const terme of ['x'.repeat(5000), `'; drop table prestataires; --`, '%_%', '<script>alert(1)</script>', '😀'.repeat(200)]) {
    const r = await page.goto(`/recherche?terme=${encodeURIComponent(terme)}`);
    expect(r?.status(), terme.slice(0, 20)).toBeLessThan(500);
    await sansDetailTechnique(page);
  }
});

test('WEB-018 @mobile pages publiques sans défilement horizontal', async ({ page }) => {
  const d = lire();
  for (const chemin of ['/', '/recherche', `/prestataires/${d.fiches.A}`, '/connexion', '/inscription', '/conditions']) {
    await page.goto(chemin);
    const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(deborde, chemin).toBe(false);
  }
});

test('WEB-019 @webkit Safari : accueil, recherche, fiche', async ({ page }) => {
  const d = lire();
  await page.goto('/');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await page.goto('/recherche');
  await page.goto(`/prestataires/${d.fiches.A}`);
  await expect(page.getByText(`Audit A ${d.suffixe}`).first()).toBeVisible();
});

test('WEB-020 @webkit Safari : connexion (cookies Secure sur http://localhost)', async ({ page, context }) => {
  const d = lire();
  await page.goto('/connexion?retour=%2Freservations');
  await page.getByPlaceholder('vous@exemple.sn').fill(d.comptes.clientA.email);
  await page.getByPlaceholder('Votre mot de passe').fill(d.comptes.clientA.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForTimeout(3000);
  const session = (await context.cookies()).filter((c) => c.name.startsWith('sb-'));
  // WebKit n'enregistre pas les cookies « Secure » sur http://localhost : le banc
  // local ne peut pas prouver la connexion sous Safari. La production est en HTTPS.
  test.info().annotations.push({ type: 'constat', description: `cookies de session gardés par WebKit : ${session.length}` });
  test.skip(session.length === 0, 'Bloqué par l’environnement : cookies Secure refusés sur http://localhost (WebKit)');
  await expect(page).toHaveURL(/\/reservations/);
});
