import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

// Ce fichier passe avant moderation.spec.ts, qui masque la seconde fiche.

/**
 * En changeant vite de mois, la réponse du mois quitté peut arriver après celle
 * du mois affiché : elle ne doit pas le recouvrir (tous les jours « passés »).
 */
test('le calendrier ne mélange pas deux mois', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.client, `/prestataires/${d.fiche2}/reserver?prestation=${d.prestationModele}`);

  let signaler = () => {};
  const monte = new Promise<void>((r) => (signaler = r));
  let lente: Promise<unknown> | undefined;
  await page.route('**/rest/v1/rpc/calendrier_prestataire', async (route) => {
    if (!lente) {
      lente = route.request().response();
      signaler();
      await new Promise((r) => setTimeout(r, 1500));
    }
    await route.continue();
  });
  await page.reload();
  await monte; // le calendrier a demandé son mois : la page répond aux clics
  await page.getByRole('button', { name: 'Mois suivant' }).click();
  const libres = page.locator('.calendrier button.libre');
  await expect(libres.first()).toBeVisible();
  await lente;
  await page.waitForTimeout(300);
  await expect(libres.first()).toBeVisible();
});
