import { expect, test, type Page } from '@playwright/test';
import { service } from './local';
import { actionsStables, actionsUtilisables, panneauA } from './actions-fiche';

/**
 * Lot 4 (05/11/2026) : le segment « Quand » écrit la date dans la langue de la page, quelle que
 * soit celle du navigateur (ici en-US), reste vide par défaut et s'efface ; le champ natif garde la
 * saisie et la valeur envoyée. Finitions : texte « Où » anglais entier, « Filtres » à 44 px, une
 * seule action orange à la fois sur la fiche en téléphone.
 */

/** Un jour à venir (aaaa-mm-jj), jamais aujourd'hui. */
function jourAVenir(n = 9) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const lue = (jour: string, locale: string) => {
  const d = new Date(`${jour}T12:00:00`);
  return d.getFullYear() === new Date().getFullYear()
    ? d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
    : d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
async function langue(page: Page, baseURL: string | undefined, lg: 'fr' | 'en') {
  await page.context().addCookies([{ name: 'langue', value: lg, url: baseURL! }]);
}
const segment = (page: Page) => page.locator('.segment-date');

test('quand : la date suit la langue de la page, pas celle du navigateur', async ({ page, baseURL }) => {
  const jour = jourAVenir();
  await langue(page, baseURL, 'fr');
  await page.goto(`/recherche?jour=${jour}`);
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'fr-FR'));
  await expect(page.locator('input[name="jour"]')).toHaveValue(jour);
  await langue(page, baseURL, 'en');
  await page.goto(`/recherche?jour=${jour}`);
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'en-GB'));
});

test('quand : vide par défaut, aujourd’hui jamais présélectionné', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  for (const chemin of ['/', '/recherche']) {
    await page.goto(chemin);
    await expect(segment(page).locator('.date-choix')).toHaveText('Toutes les dates');
    await expect(page.locator('input[name="jour"]')).toHaveValue('');
    await expect(segment(page).getByRole('button', { name: 'Effacer la date' })).toHaveCount(0);
  }
  await langue(page, baseURL, 'en');
  await page.goto('/en');
  await expect(segment(page).locator('.date-choix')).toHaveText('Any date');
});

test('quand : choisir, envoyer, effacer', async ({ page, baseURL }) => {
  const jour = jourAVenir(12);
  await langue(page, baseURL, 'fr');
  await page.goto('/recherche');
  // Le champ natif reçoit la valeur, comme le ferait son calendrier.
  await page.locator('input[name="jour"]').fill(jour);
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'fr-FR'));
  await page.getByRole('main').getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(new RegExp(`jour=${jour}`));
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'fr-FR'));
  const effacer = segment(page).getByRole('button', { name: 'Effacer la date' });
  expect((await effacer.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await effacer.click();
  await expect(segment(page).locator('.date-choix')).toHaveText('Toutes les dates');
  await expect(segment(page).locator('.date-choix')).toBeFocused();
  await page.getByRole('main').getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).not.toHaveURL(new RegExp(`jour=${jour}`));
});

test('quand : au clavier, Tab puis Entrée ouvre le calendrier du navigateur', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { ouvertures: number };
    w.ouvertures = 0;
    HTMLInputElement.prototype.showPicker = function () {
      w.ouvertures += 1;
    };
  });
  await langue(page, baseURL, 'fr');
  await page.goto('/recherche');
  await page.locator('input[name="zone"]').focus();
  await page.keyboard.press('Tab');
  const bouton = segment(page).locator('.date-choix');
  await expect(bouton).toBeFocused();
  // Nom accessible : l'intitulé du segment, puis ce qu'il contient.
  await expect(bouton).toHaveAccessibleName(/Quand · facultatif Toutes les dates/);
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => (window as unknown as { ouvertures: number }).ouvertures)).toBe(1);
  // Le champ natif, caché, n'est pas un arrêt de tabulation de plus.
  await page.keyboard.press('Tab');
  await expect(page.locator('input[name="jour"]')).not.toBeFocused();
});

test('quand : sans showPicker, le champ natif s’affiche et prend le focus', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    // Navigateur ancien : la méthode n'existe pas.
    delete (HTMLInputElement.prototype as Partial<HTMLInputElement>).showPicker;
  });
  await langue(page, baseURL, 'fr');
  await page.goto('/recherche');
  await segment(page).locator('.date-choix').click();
  await expect(segment(page)).toHaveClass(/repli/);
  const natif = page.locator('input[name="jour"]');
  await expect(natif).toBeFocused();
  expect(await natif.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});

test('quand : la date et son intitulé tiennent sur une ligne, de 1280 à 390 px', async ({ page, baseURL }) => {
  const annee = new Date().getFullYear();
  // Les plus longues : « Wednesday 30 December » cette année, puis une autre année.
  const jours = [`${annee}-12-30`, `${annee + 1}-09-29`].filter((j) => j > jourAVenir(0));
  for (const lg of ['fr', 'en'] as const) {
    await langue(page, baseURL, lg);
    for (const largeur of [1280, 1024, 768, 390]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      for (const jour of jours) {
        await page.goto(`/recherche?jour=${jour}`);
        const lignes = await page.evaluate(() =>
          ['.date-choix', '.segment-date .segment-titre'].map((s) => {
            const e = document.querySelector(s)!;
            return Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
          }),
        );
        expect(lignes, `${lg} ${largeur} px ${jour}`).toEqual([1, 1]);
      }
    }
  }
});

test('finitions : « Où » entier en français et en anglais, « Filtres » à 44 px', async ({ page, baseURL }) => {
  for (const [lg, chemin] of [['en', '/en'], ['en', '/recherche'], ['fr', '/'], ['fr', '/recherche']] as const) {
    await langue(page, baseURL, lg);
    for (const largeur of [1280, 1024]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      await page.goto(chemin);
      const zone = page.locator('input[name="zone"]');
      const mesure = await zone.evaluate((e: HTMLInputElement) => {
        const c = document.createElement('canvas').getContext('2d')!;
        const s = getComputedStyle(e);
        c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        return { texte: c.measureText(e.placeholder).width, place: e.clientWidth };
      });
      expect(mesure.texte, `${lg} ${chemin} à ${largeur} px`).toBeLessThanOrEqual(mesure.place);
    }
  }
  await page.goto('/recherche');
  const filtres = page.locator('.barre-recherche > details > summary');
  expect((await filtres.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('@mobile quand : au doigt, la touche atteint le champ natif', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  await page.goto('/recherche');
  const boite = (await segment(page).boundingBox())!;
  const touche = await page.evaluate(({ x, y }) => (document.elementFromPoint(x, y) as HTMLElement | null)?.getAttribute('name'), {
    x: boite.x + boite.width / 3,
    y: boite.y + boite.height / 2,
  });
  expect(touche).toBe('jour');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

/**
 * R29-1 (revue Codex) : une date choisie dans le champ natif **avant** l'hydratation est gardée —
 * affichage, valeur et envoi concordent. Seuls les scripts sont retenus ; le serveur n'est pas touché.
 */
async function avantHydratation(page: Page, chemin: string, choisir: () => Promise<void>) {
  let lacher!: () => void;
  const verrou = new Promise<void>((r) => (lacher = r));
  await page.route('**/*.js', async (route) => {
    await verrou;
    await route.continue();
  });
  await page.goto(chemin, { waitUntil: 'commit' });
  await page.locator('input[name="jour"]').waitFor({ state: 'attached' });
  await choisir();
  lacher();
  await page.waitForLoadState('networkidle');
}
const envoye = (page: Page) =>
  page.locator('input[name="jour"]').evaluate((e: HTMLInputElement) => new FormData(e.form!).get('jour'));

test('quand : une date choisie avant le chargement des scripts est gardée (R29-1)', async ({ page, baseURL }) => {
  const jour = jourAVenir(15);
  await langue(page, baseURL, 'fr');
  await avantHydratation(page, '/recherche', () => page.locator('input[name="jour"]').fill(jour));
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'fr-FR'));
  await expect(page.locator('input[name="jour"]')).toHaveValue(jour);
  expect(await envoye(page)).toBe(jour);
  // Et le champ reste vivant : effacer remet tout à vide.
  await segment(page).getByRole('button', { name: 'Effacer la date' }).click();
  await expect(segment(page).locator('.date-choix')).toHaveText('Toutes les dates');
  expect(await envoye(page)).toBe('');
});

test('quand : une date de l’adresse effacée avant le chargement des scripts reste effacée (R29-1)', async ({ page, baseURL }) => {
  const jour = jourAVenir(18);
  await langue(page, baseURL, 'fr');
  await avantHydratation(page, `/recherche?jour=${jour}`, async () => {
    const natif = page.locator('input[name="jour"]');
    await expect(natif).toHaveValue(jour);
    await natif.fill('');
  });
  await expect(segment(page).locator('.date-choix')).toHaveText('Toutes les dates');
  await expect(page.locator('input[name="jour"]')).toHaveValue('');
  expect(await envoye(page)).toBe('');
  await expect(segment(page).getByRole('button', { name: 'Effacer la date' })).toHaveCount(0);
});

test('@mobile quand : au doigt avant le chargement des scripts, la date touchée est gardée (R29-1)', async ({ page, baseURL }) => {
  const jour = jourAVenir(16);
  await langue(page, baseURL, 'fr');
  await avantHydratation(page, '/recherche', async () => {
    // Le doigt atteint le champ natif transparent, même sans scripts (CSS seule)…
    const boite = (await segment(page).boundingBox())!;
    await page.touchscreen.tap(boite.x + boite.width / 3, boite.y + boite.height / 2);
    await expect(page.locator('input[name="jour"]')).toBeFocused();
    // …et le sélecteur du système y écrit la date.
    await page.locator('input[name="jour"]').fill(jour);
  });
  await expect(segment(page).locator('.date-choix')).toHaveText(lue(jour, 'fr-FR'));
  await expect(page.locator('input[name="jour"]')).toHaveValue(jour);
  expect(await envoye(page)).toBe(jour);
  await page.getByRole('main').getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(new RegExp(`jour=${jour}`));
});

test('quand : sans showPicker, Effacer au clavier rend le focus au champ natif (R29-2)', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    delete (HTMLInputElement.prototype as Partial<HTMLInputElement>).showPicker;
  });
  const jour = jourAVenir(17);
  await langue(page, baseURL, 'fr');
  await page.goto('/recherche');
  await page.locator('input[name="zone"]').focus();
  await page.keyboard.press('Tab');
  await expect(segment(page).locator('.date-choix')).toBeFocused();
  await page.keyboard.press('Enter');
  const natif = page.locator('input[name="jour"]');
  await expect(segment(page)).toHaveClass(/repli/);
  await expect(natif).toBeFocused();
  await natif.fill(jour);
  // Tab parcourt d'abord les sous-champs du champ natif (jour, mois, année), puis atteint Effacer.
  const effacer = segment(page).getByRole('button', { name: 'Effacer la date' });
  for (let i = 0; i < 4 && !(await effacer.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(effacer).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(natif).toBeFocused();
  await expect(natif).toHaveValue('');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('INPUT');
  // Le contrôle qui a le focus est bien visible.
  expect(await natif.evaluate((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0)).toBe(true);
});

/**
 * O26-2 et R29-3 : sur la fiche en téléphone, **exactement une** action de réservation utilisable,
 * à chaque position — courte fiche (écran haut) comme longue (écran bas), panneau derrière
 * l'en-tête, entrée et sortie de l'écran.
 */
test('@mobile fiche : exactement une action de réservation utilisable (O26-2, R29-3)', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  const { data: publiques } = await service().rpc('seo_fiches');
  const etats = new Set<string>();
  for (const hauteur of [600, 844, 2000]) {
    await page.setViewportSize({ width: 390, height: hauteur });
    await page.goto(`/prestataires/${publiques![0].slug}`);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let y = 0; y <= total + 150; y += 150) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await actionsStables(page, 1, `${hauteur} px, à ${y} px`);
      etats.add((await actionsUtilisables(page))[0]);
    }
  }
  // Les deux cas ont été rencontrés : l'action passe bien de la barre au panneau et retour.
  expect([...etats].sort()).toEqual(['barre', 'panneau']);
  // La place de la barre reste réservée : la page ne saute pas quand elle revient.
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom))).toBeGreaterThan(0);
});

test('@mobile fiche : panneau derrière l’en-tête, la barre reste là (R29-3)', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  const { data: publiques } = await service().rpc('seo_fiches');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/prestataires/${publiques![0].slug}`);
  const entete = await page.evaluate(() => document.querySelector('.entete')!.getBoundingClientRect().bottom);
  // Entièrement derrière l'en-tête mais dans l'écran (cas relevé : y = 8 sous un en-tête de 65), puis à moitié.
  for (const y of [8, entete - 22, entete + 4]) {
    await panneauA(page, y);
    const attendu = y >= entete ? 'panneau' : 'barre';
    await actionsStables(page, [attendu], `haut du panneau à ${y} px`);
  }
});

test('@mobile fiche : une action de la barre qui a le focus reste visible (R29-3)', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  const { data: publiques } = await service().rpc('seo_fiches');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/prestataires/${publiques![0].slug}`);
  const action = page.locator('.barre-action-fiche .bouton');
  // Panneau passé au-dessus de l'écran : la barre est là ; le clavier y entre.
  await panneauA(page, -200);
  await actionsStables(page, ['barre'], 'panneau au-dessus de l’écran');
  await action.focus();
  // Le panneau arrive à l'écran : la barre ne se replie pas sous le focus.
  await panneauA(page, 300);
  await page.waitForTimeout(300);
  await expect(action).toBeFocused();
  await expect(action).toBeVisible();
  expect(await actionsUtilisables(page)).toContain('barre');
  // Le focus part ailleurs : la barre se replie, il reste l'action du panneau.
  await page.locator('.fiche-reservation .bouton.large').focus();
  await actionsStables(page, ['panneau'], 'focus sur le panneau');
  await expect(page.locator('.fiche-reservation .bouton.large')).toBeFocused();
});
