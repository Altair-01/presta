import { expect, test, type Page } from '@playwright/test';
import { lire } from './local';

/**
 * Cartes prestataire (lot 3, 05/11/2026) : un seul gabarit partout — couverture ou icône de la
 * famille, badge, nom et note au même endroit, métier et lieu, prix explicite —, la carte entière
 * en un lien, un retour au survol et au focus sans information cachée, aucun mouvement si l'on
 * réduit les animations. La seconde fiche de la préparation n'a pas de photo : c'est le repli.
 */

const PRIX = /^(dès [\d\s\u202f\u00a0]+ FCFA|Sur devis)$/;

async function carteDe(page: Page, nom: string) {
  const carte = page.locator('.fiche-carte').filter({ has: page.locator('.nom', { hasText: nom }) });
  await expect(carte).toHaveCount(1);
  return carte;
}

/** Tab jusqu'à la carte voulue, au vrai clavier (aucun focus posé par script). */
async function tabulerJusqua(page: Page, nom: string) {
  await page.locator('h1').first().click();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const ici = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.querySelector('.nom')?.textContent ?? null);
    if (ici === nom) return;
  }
  throw new Error(`carte « ${nom} » jamais atteinte au clavier`);
}

test('cartes : même gabarit partout, prix explicite, repli sans photo', async ({ page }) => {
  for (const chemin of ['/', '/recherche', '/dakar']) {
    await page.goto(chemin);
    const cartes = page.locator('.fiche-carte');
    if (chemin !== '/dakar') await expect(cartes.first()).toBeVisible();
    for (const carte of await cartes.all()) {
      // Ordre fixe : couverture (badge dedans), puis nom et note, métier, pied avec le prix.
      const ordre = await carte.evaluate((c) => [...c.querySelectorAll('.couverture, .verifie, .nom, .note, .metier, .prix')].map((e) => e.className.split(' ')[0]));
      expect(ordre).toEqual(['couverture', 'verifie', 'nom', 'note', 'metier', 'prix']);
      await expect(carte.locator('.prix')).toHaveText(PRIX);
      await expect(carte.locator('.note')).toHaveText(/^(★ \d,\d \(\d+\)|Nouveau)$/);
    }
  }
  const { nomFiche2 } = lire();
  await page.goto('/recherche');
  const carte = await carteDe(page, nomFiche2);
  const repli = carte.locator('.couverture .repli svg');
  await expect(repli).toBeVisible();
  expect(await carte.locator('.couverture').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 244, 230)');
  // Nom accessible : ce qui est écrit, le nom en tête.
  expect(await carte.getAttribute('aria-label')).toMatch(new RegExp(`^${nomFiche2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\. `));
});

test('cartes en anglais : prix et note traduits', async ({ page }) => {
  await page.goto('/en');
  const cartes = page.locator('.fiche-carte');
  await expect(cartes.first()).toBeVisible();
  for (const carte of await cartes.all()) {
    await expect(carte.locator('.prix')).toHaveText(/^(from .+|On quote)$/);
    await expect(carte.locator('.note')).toHaveText(/^(★ \d\.\d \(\d+\)|New)$/);
  }
});

test('cartes : noms et métiers très longs entiers, sans débordement', async ({ page }) => {
  for (const largeur of [1280, 390, 320]) {
    await page.setViewportSize({ width: largeur, height: 900 });
    await page.goto('/recherche');
    const carte = page.locator('.fiche-carte').first();
    const avant = await carte.boundingBox();
    // Cas limite écrit dans la page : aucune fiche réelle ne porte un nom pareil.
    await carte.evaluate((c) => {
      c.querySelector('.nom')!.textContent = 'Établissement de coiffure, maquillage et soins traditionnels Sokhna Diarra Mbacké-Ndiaye-Thiaroye-sur-Mer';
      c.querySelector('.metier')!.textContent = 'Organisateur / organisatrice de cérémonies familiales et religieuses · Parcelles Assainies Unité 26, Keur Massar';
    });
    for (const champ of ['.nom', '.metier']) {
      const mesure = await carte.locator(champ).evaluate((e) => ({ ellipse: getComputedStyle(e).textOverflow, deborde: e.scrollWidth > e.clientWidth + 1, lignes: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) }));
      expect(mesure.ellipse).not.toBe('ellipsis');
      expect(mesure.deborde).toBe(false);
      expect(mesure.lignes).toBeGreaterThan(1);
    }
    expect((await carte.boundingBox())!.width).toBeCloseTo(avant!.width, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // La note reste dans la carte, à sa place, même sous un nom de trois lignes.
    const note = (await carte.locator('.note').boundingBox())!;
    const boite = (await carte.boundingBox())!;
    expect(note.x + note.width).toBeLessThanOrEqual(boite.x + boite.width + 0.5);
  }
});

test('cartes : Tab, focus visible, retour et Entrée ouvre la fiche', async ({ page }) => {
  const { nomFiche2 } = lire();
  await page.goto('/recherche');
  await tabulerJusqua(page, nomFiche2);
  const carte = await carteDe(page, nomFiche2);
  await expect(carte).toBeFocused();
  await page.waitForTimeout(250);
  const style = await carte.evaluate((c) => {
    const s = getComputedStyle(c);
    return { contour: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, transform: s.transform, bordure: s.borderTopColor, ombre: s.boxShadow, nom: getComputedStyle(c.querySelector('.nom')!).color, transition: s.transitionProperty };
  });
  expect(style.contour).toBe('solid 2px rgb(229, 83, 42)');
  expect(style.transform).toBe('matrix(1, 0, 0, 1, 0, -2)');
  expect(style.bordure).toBe('rgba(255, 107, 61, 0.45)');
  expect(style.ombre).toContain('rgba(53, 21, 15, 0.09)');
  expect(style.nom).toBe('rgb(196, 67, 31)');
  expect(style.transition).not.toContain('all');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/prestataires\//);
  await expect(page.locator('h1')).toHaveText(nomFiche2);
});

test('cartes : animations réduites, les couleurs seules', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { nomFiche2 } = lire();
  await page.goto('/recherche');
  const carte = await carteDe(page, nomFiche2);
  await carte.hover();
  await page.waitForTimeout(250);
  expect(await carte.evaluate((c) => getComputedStyle(c).transform)).toBe('none');
  expect(await carte.evaluate((c) => getComputedStyle(c).borderTopColor)).toBe('rgba(255, 107, 61, 0.45)');
  await tabulerJusqua(page, nomFiche2);
  expect(await carte.evaluate((c) => getComputedStyle(c).transform)).toBe('none');
});

test('@mobile cartes : couchées dans une grille, debout dans le carrousel', async ({ page }) => {
  await page.goto('/recherche');
  const carte = page.locator('.grille > .fiche-carte').first();
  const couv = (await carte.locator('.couverture').boundingBox())!;
  const corps = (await carte.locator('.corps').boundingBox())!;
  expect(couv.x + couv.width).toBeLessThanOrEqual(corps.x + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto('/');
  const debout = page.locator('.fiche-carte').first();
  const c2 = (await debout.locator('.couverture').boundingBox())!;
  const b2 = (await debout.locator('.corps').boundingBox())!;
  expect(c2.y + c2.height).toBeLessThanOrEqual(b2.y + 0.5);
});
