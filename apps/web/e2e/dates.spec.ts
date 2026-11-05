import { expect, test, type Page } from '@playwright/test';
import { service } from './local';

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

test('@mobile fiche : une seule action orange à la fois (O26-2)', async ({ page, baseURL }) => {
  await langue(page, baseURL, 'fr');
  const { data: publiques } = await service().rpc('seo_fiches');
  await page.goto(`/prestataires/${publiques![0].slug}`);
  const barre = page.getByRole('region', { name: 'Réservation' });
  const panneau = page.locator('aside.fiche-reservation .bouton').first();
  const pleinsVisibles = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.bouton.plein')].filter((b) => {
        const r = b.getBoundingClientRect();
        const s = getComputedStyle(b);
        return r.bottom > 0 && r.top < innerHeight && r.width > 0 && s.visibility !== 'hidden' && getComputedStyle(b.closest('.barre-action-fiche') ?? b).visibility !== 'hidden';
      }).length,
    );
  const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= hauteur; y += 300) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(260);
    expect(await pleinsVisibles(), `à ${y} px`).toBeLessThanOrEqual(1);
  }
  await panneau.scrollIntoViewIfNeeded();
  await expect(barre).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  // La place de la barre reste réservée : la page ne saute pas quand elle revient.
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom))).toBeGreaterThan(0);
});
