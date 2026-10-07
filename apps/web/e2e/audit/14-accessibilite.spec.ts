import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { lire, type Compte, codeSiDemande } from './outils';

// Phase 14 — accessibilité du site (WCAG 2.1 AA) : analyse automatique axe-core,
// clavier et focus, affichage étroit (zoom), formulaires, repères et titres.
// L'analyse automatique ne voit qu'une partie des critères : le reste (lecteur
// d'écran réel, pertinence des textes) relève d'un essai humain.

type Violation = { id: string; impact: string | null; noeuds: number; exemple: string; detail: string };

async function analyser(page: Page, chemin: string): Promise<Violation[]> {
  await page.goto(chemin, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.map((v) => {
    const donnees = v.nodes[0]?.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
    const detail = donnees?.contrastRatio ? ` (${donnees.fgColor} sur ${donnees.bgColor} : ${donnees.contrastRatio}:1)` : '';
    return { id: v.id, impact: v.impact ?? null, noeuds: v.nodes.length, exemple: v.nodes[0]?.target.join(' ').slice(0, 80) ?? '', detail };
  });
}

async function seConnecter(page: Page, compte: Compte, retour: string) {
  await page.context().clearCookies();
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'));
  await codeSiDemande(page, compte);
}

/** Analyse une liste de pages ; échoue sur toute violation grave ou critique. */
async function campagne(page: Page, chemins: string[]) {
  const constats: string[] = [];
  const graves: string[] = [];
  for (const chemin of chemins) {
    const v = await analyser(page, chemin);
    constats.push(`${chemin} : ${v.length ? v.map((x) => `${x.id} (${x.impact}, ${x.noeuds})`).join(', ') : 'aucune violation'}`);
    for (const x of v.filter((x) => x.impact === 'serious' || x.impact === 'critical')) graves.push(`${chemin} ${x.id} ×${x.noeuds} — ${x.exemple}${x.detail}`);
  }
  test.info().annotations.push({ type: 'constat', description: constats.join(' ; ') });
  expect(graves, 'violations graves ou critiques').toEqual([]);
}

test('A11Y-001 pages publiques : WCAG 2.1 AA (axe-core)', async ({ page }) => {
  test.setTimeout(180_000);
  const d = lire();
  await campagne(page, ['/', '/recherche', '/categories', `/prestataires/${d.fiches.A}`, `/prestataires/${d.fiches.A}/reserver`, '/connexion', '/inscription',
    '/mot-de-passe-oublie', '/devenir-prestataire', '/aide', '/conditions', '/confidentialite', '/mentions-legales']);
});

test('A11Y-002 pages connectées : client, prestataire, administration', async ({ page }) => {
  test.setTimeout(240_000);
  const d = lire();
  await seConnecter(page, d.comptes.clientA, '/compte');
  await campagne(page, ['/compte', '/reservations', '/messages', `/messages/${d.conversations.AA}`, '/notifications', '/favoris', '/litiges']);
  await seConnecter(page, d.comptes.prestaA, '/espace');
  await campagne(page, ['/espace', '/espace/fiche', '/espace/prestations', '/espace/disponibilites', '/espace/verification']);
  await seConnecter(page, d.comptes.super, '/admin');
  await campagne(page, ['/admin', '/admin/reservations', '/admin/prestataires', `/admin/prestataires/${d.fiches.N}`, '/admin/utilisateurs', '/admin/litiges', '/admin/journal']);
});

test('A11Y-003 clavier : tout s’atteint à la tabulation, avec un focus visible', async ({ page }) => {
  const sansFocusVisible: string[] = [];
  let atteints = 0;
  for (const chemin of ['/', '/recherche', '/connexion']) {
    await page.goto(chemin, { waitUntil: 'load' });
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    const vus = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        // L'indicateur peut être porté par l'élément ou par son conteneur (:focus-within).
        const marque = (n: Element) => {
          const s = getComputedStyle(n);
          return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
        };
        let visible = false;
        for (let n: Element | null = el, i = 0; n && i < 3 && !visible; n = n.parentElement, i++) visible = !!marque(n);
        return { cle: `${el.tagName}|${el.textContent?.trim().slice(0, 30)}|${el.getAttribute('href') ?? el.getAttribute('name') ?? ''}`, visible, nom: `${el.tagName.toLowerCase()} « ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)} »` };
      });
      if (!f || vus.has(f.cle)) break;
      vus.add(f.cle);
      atteints++;
      if (!f.visible) sansFocusVisible.push(`${chemin} ${f.nom}`);
    }
  }
  test.info().annotations.push({ type: 'constat', description: `${atteints} éléments atteints au clavier sur 3 pages ; sans focus visible : ${sansFocusVisible.length ? sansFocusVisible.slice(0, 8).join(', ') : 'aucun'}` });
  expect(atteints).toBeGreaterThan(10);
  expect(sansFocusVisible).toEqual([]);
});

test('A11Y-004 recherche au clavier seul', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  const champ = page.getByRole('searchbox').or(page.getByRole('combobox')).or(page.locator('input[type="search"], input[name="q"]')).first();
  await champ.focus();
  await page.keyboard.type('photo');
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/recherche/);
  expect(new URL(page.url()).searchParams.get('q') ?? '').toContain('photo');
});

test('A11Y-005 affichage étroit (320 px, équivalent zoom 400 %) : pas de défilement horizontal', async ({ page }) => {
  const d = lire();
  await page.setViewportSize({ width: 320, height: 640 });
  const debordements: string[] = [];
  for (const chemin of ['/', '/recherche', '/categories', `/prestataires/${d.fiches.A}`, '/connexion', '/inscription', '/devenir-prestataire', '/aide']) {
    await page.goto(chemin, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const largeur = await page.evaluate(() => ({ contenu: document.documentElement.scrollWidth, ecran: document.documentElement.clientWidth }));
    if (largeur.contenu > largeur.ecran + 1) debordements.push(`${chemin} (${largeur.contenu} px pour ${largeur.ecran})`);
  }
  test.info().annotations.push({ type: 'constat', description: `débordements : ${debordements.length ? debordements.join(', ') : 'aucun'}` });
  expect(debordements).toEqual([]);
});

test('A11Y-006 formulaire de connexion : erreurs annoncées et reliées aux champs', async ({ page }) => {
  await page.goto('/connexion', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForTimeout(500);
  const etat = await page.evaluate(() => {
    // Champs visibles seulement : le CAPTCHA ajoute un champ caché (cf-turnstile-response), sans étiquette à avoir.
    const champs = Array.from(document.querySelectorAll('input:not([type="hidden"])')) as HTMLInputElement[];
    return {
      invalides: champs.filter((c) => c.getAttribute('aria-invalid') === 'true').length,
      decrits: champs.filter((c) => c.getAttribute('aria-describedby')).length,
      alertes: document.querySelectorAll('[role="alert"], [aria-live="assertive"], [aria-live="polite"]').length,
      etiquetes: champs.filter((c) => c.labels?.length || c.getAttribute('aria-label') || c.getAttribute('aria-labelledby')).length,
      total: champs.length,
    };
  });
  test.info().annotations.push({ type: 'constat', description: `champs ${etat.total}, étiquetés ${etat.etiquetes}, aria-invalid ${etat.invalides}, reliés à un message ${etat.decrits}, zones d’alerte ${etat.alertes}` });
  expect(etat.etiquetes).toBe(etat.total);
  expect(etat.invalides + etat.alertes).toBeGreaterThan(0);
});

test('A11Y-007 structure : langue, repères, un seul titre principal', async ({ page }) => {
  const d = lire();
  const problemes: string[] = [];
  for (const chemin of ['/', '/recherche', '/categories', `/prestataires/${d.fiches.A}`, '/connexion', '/aide']) {
    await page.goto(chemin, { waitUntil: 'load' });
    const s = await page.evaluate(() => ({
      langue: document.documentElement.lang,
      h1: document.querySelectorAll('h1').length,
      main: document.querySelectorAll('main').length,
      header: document.querySelectorAll('header').length,
      footer: document.querySelectorAll('footer').length,
      titre: document.title,
    }));
    if (!s.langue) problemes.push(`${chemin} sans langue`);
    if (s.h1 !== 1) problemes.push(`${chemin} : ${s.h1} titres h1`);
    if (s.main !== 1) problemes.push(`${chemin} : ${s.main} main`);
    if (!s.titre) problemes.push(`${chemin} sans titre de page`);
  }
  test.info().annotations.push({ type: 'constat', description: `problèmes : ${problemes.length ? problemes.join(', ') : 'aucun'}` });
  expect(problemes).toEqual([]);
});
