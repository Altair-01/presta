import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/**
 * Inventaire des cookies et du stockage, en navigateur (05/11/2026, revue de la PR #32). Parcours
 * joués : visiteur en français (bandeau refusé puis accepté, recherche, fiche, CAPTCHA de connexion
 * et d'inscription, mot de passe oublié), visiteur en anglais (adresses /en, changement de langue
 * par le pied de page), compte connecté (compte, réservations, messages, notifications, puis
 * déconnexion). Tout ce qui est relevé — cookies de tous les domaines, stockage local et de
 * session, bases IndexedDB, de la page et de chaque cadre (avec son origine) — doit figurer dans
 * `06-detail-des-cookies.md`.
 * Non couvert ici : l'aperçu du site en construction (le serveur de test n'est pas en
 * construction ; couvert par `src/lib/inventaire-cookies.test.ts`, qui lit le code) et le
 * CAPTCHA de production (clé d'essai de Cloudflare en local ; relevé public du 05/11/2026 :
 * `cf.turnstile.u` dans le stockage de challenges.cloudflare.com, inventorié dans `06`).
 */
test.use({ storageState: { cookies: [], origins: [] } });

const racine = join(__dirname, '../../..');
const inventaire = ['docs/legal/06-detail-des-cookies.md']
  .map((f) => join(racine, f))
  .find(existsSync)!;
const texte = readFileSync(inventaire, 'utf8');

type Releve = Map<string, Set<string>>;
const details = new Map<string, string>();
const generique = (nom: string) =>
  nom
    .replace(/^sb-[^-]+-auth-token-flow-[0-9a-f]+-code-verifier$/, 'sb-…-auth-token-flow-<empreinte>-code-verifier')
    .replace(/^sb-[^-]+-(auth-token(?:-flows)?(?:-code-verifier)?)(\.\d+)?$/, 'sb-…-$1').replace(/presta\.langue\.serveur\..+$/, 'presta.langue.serveur.<identifiant du compte>');

async function relever(page: Page, context: BrowserContext, releve: Releve, etape: string) {
  const noter = (cle: string) => (releve.get(cle) ?? releve.set(cle, new Set()).get(cle)!).add(etape);
  for (const c of await context.cookies()) {
    noter(`cookie ${generique(c.name)} (${c.domain.replace(/^\./, '')})`);
    details.set(generique(c.name), `${c.domain} httpOnly=${c.httpOnly} expire=${c.expires > 0 ? `${Math.round((c.expires * 1000 - Date.now()) / 86_400_000)} j` : 'session'}`);
  }
  // Chaque cadre a son propre stockage (celui de Cloudflare pour le CAPTCHA, par exemple) : il est
  // relevé avec son origine. Un cadre illisible (en cours de chargement ou détaché) est compté, pour
  // qu'un relevé incomplet ne passe pas inaperçu.
  for (const cadre of page.frames()) {
    let stockage: { origine: string; local: string[]; session: string[]; bases: string[] };
    try {
      stockage = await cadre.evaluate(async () => ({
        origine: location.origin,
        local: Object.keys(localStorage),
        session: Object.keys(sessionStorage),
        bases: 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name ?? '') : [],
      }));
    } catch {
      if (cadre.url() && cadre.url() !== 'about:blank') illisibles.add(`${etape} : ${new URL(cadre.url()).origin}`);
      continue;
    }
    const ou = stockage.origine.replace(/^https?:\/\//, '');
    for (const k of stockage.local) noter(`localStorage ${generique(k)} (${ou})`);
    for (const k of stockage.session) noter(`sessionStorage ${k} (${ou})`);
    for (const k of stockage.bases) noter(`IndexedDB ${k} (${ou})`);
  }
}
const illisibles = new Set<string>();

function verifier(releve: Releve) {
  const absents = [...releve.keys()].filter((cle) => {
    const nom = cle.replace(/^\S+ /, '').replace(/ \(.*\)$/, '');
    return !texte.includes(`\`${nom}\``);
  });
  console.log(`Relevé (${inventaire.replace(racine + '/', '')}) :\n` + [...releve].map(([k, v]) => `  ${k} ← ${[...v].join(', ')}`).join('\n'));
  console.log([...details].map(([k, v]) => `  ${k} : ${v}`).join('\n'));
  expect(absents, 'relevé dans le navigateur, absent du détail des cookies').toEqual([]);
  expect([...illisibles], 'cadres dont le stockage n\'a pas pu être lu').toEqual([]);
}

test('visiteur, français puis anglais : tout cookie et tout stockage relevés sont inventoriés', async ({ page, context }) => {
  test.setTimeout(150_000);
  const releve: Releve = new Map();
  await page.goto('/');
  await page.getByRole('region', { name: 'Vos choix sur ce site' }).getByRole('button', { name: 'Refuser' }).click();
  await relever(page, context, releve, 'accueil, refus');
  await page.getByRole('button', { name: 'Gérer les cookies' }).click();
  await page.getByRole('region', { name: 'Vos choix sur ce site' }).getByRole('button', { name: 'Accepter' }).click();
  await relever(page, context, releve, 'accueil, accord');
  await page.goto('/recherche');
  const fiche = page.locator('a[href^="/prestataires/"]').first();
  if (await fiche.count()) {
    await fiche.click();
    await page.waitForURL(/\/prestataires\//);
    await page.waitForLoadState('load');
  }
  await relever(page, context, releve, 'recherche et fiche');
  for (const chemin of ['/connexion', '/inscription']) {
    await page.goto(chemin);
    // CAPTCHA : le cadre de Cloudflare (clé d'essai en local) a le temps de se charger.
    await page.waitForTimeout(4_000);
    // Le CAPTCHA s'est-il vraiment chargé ? (sinon, ce parcours ne prouverait rien)
    expect(page.frames().some((f) => f.url().startsWith('https://challenges.cloudflare.com/')), `${chemin} : cadre Turnstile`).toBe(true);
    await relever(page, context, releve, `${chemin} (CAPTCHA)`);
  }
  await page.goto('/mot-de-passe-oublie');
  await page.locator('input[type="email"]').fill(`inventaire-${crypto.randomUUID()}@audit.test`);
  await page.waitForTimeout(3_000);
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await page.waitForTimeout(3_000);
  await relever(page, context, releve, 'mot de passe oublié');

  await page.goto('/en');
  await relever(page, context, releve, '/en');
  await page.goto('/en/services');
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Français' }).click();
  await page.waitForLoadState('load');
  await relever(page, context, releve, 'changement de langue');
  verifier(releve);
});

test('compte connecté, puis déconnexion : tout cookie et tout stockage relevés sont inventoriés', async ({ page, context }) => {
  test.setTimeout(120_000);
  const s = service();
  const suffixe = crypto.randomUUID();
  const compte = { email: `inventaire-${suffixe}@audit.test`, motDePasse: `Inventaire-${suffixe}A1` };
  const { data, error } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse, email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Compte Inventaire E2E', role: 'client' } });
  if (error) throw error;
  try {
    const releve: Releve = new Map();
    await page.goto('/');
    await page.getByRole('region', { name: 'Vos choix sur ce site' }).getByRole('button', { name: 'Accepter' }).click();
    await seConnecter(page, compte, '/compte');
    await relever(page, context, releve, 'connexion');
    for (const chemin of ['/compte', '/reservations', '/messages', '/notifications']) {
      await page.goto(chemin);
      await page.waitForTimeout(2_000);
      await relever(page, context, releve, chemin);
    }
    await page.goto('/compte');
    await page.getByRole('button', { name: 'Se déconnecter' }).first().click();
    await page.waitForURL((url) => !url.pathname.startsWith('/compte'));
    await relever(page, context, releve, 'déconnexion');
    const restants = (await context.cookies()).map((c) => c.name).filter((n) => /auth-token/.test(n) && !/code-verifier/.test(n));
    expect(restants, 'la déconnexion efface la session').toEqual([]);
    verifier(releve);
  } finally {
    await s.auth.admin.deleteUser(data.user.id);
  }
});
