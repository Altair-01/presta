import type { Page } from '@playwright/test';

/**
 * Actions de réservation de la fiche **utilisables** (revue Codex R29-3) : visibles, entières entre
 * le bas de l'en-tête collant et le bas de l'écran, et touchables au centre et près de leurs bords.
 * « À l'écran » ne suffit pas : derrière l'en-tête, une action n'est pas touchable.
 */
export const actionsUtilisables = (page: Page) =>
  page.evaluate(() => {
    const haut = Math.max(0, document.querySelector('.entete')?.getBoundingClientRect().bottom ?? 0);
    return [...document.querySelectorAll<HTMLElement>('.barre-action-fiche .bouton, .fiche-reservation .bouton.large')]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height || r.top < haut || r.bottom > innerHeight) return false;
        if (getComputedStyle(b).visibility === 'hidden') return false;
        // Un centre dégagé ne suffit pas : la barre peut recouvrir seulement le bas du bouton.
        // Les milieux des bords restent dans les boutons arrondis (contrairement aux coins).
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        return [[x, y], [x, r.top + 1], [x, r.bottom - 1], [r.left + 1, y], [r.right - 1, y]].every(([px, py]) => {
          const dessus = document.elementFromPoint(px, py);
          return Boolean(dessus && b.contains(dessus));
        });
      })
      .map((b) => (b.closest('.barre-action-fiche') ? 'barre' : 'panneau'));
  });

/** Fait défiler pour que le haut de l'action du panneau soit à `y` px du haut de l'écran. */
export const panneauA = (page: Page, y: number) =>
  page.evaluate((y) => {
    const b = document.querySelector<HTMLElement>('.fiche-reservation .bouton.large')!;
    window.scrollTo(0, window.scrollY + b.getBoundingClientRect().top - y);
    return b.getBoundingClientRect().top;
  }, y);

/**
 * Attend les actions utilisables `attendu`, puis vérifie qu'elles **tiennent** : la barre glisse en
 * 180 ms et l'état peut changer une image plus tard ; un état passager ne compte pas.
 */
export async function actionsStables(page: Page, attendu: string[] | number, message: string) {
  const { expect } = await import('@playwright/test');
  const lire = async () => {
    const a = await actionsUtilisables(page);
    return typeof attendu === 'number' ? a.length : a;
  };
  await expect.poll(lire, { message }).toEqual(attendu);
  await page.waitForTimeout(400);
  expect(await lire(), `${message} (après 400 ms)`).toEqual(attendu);
}
