import { expect, test } from '@playwright/test';
import { lire } from './outils';

// Audit UX/UI du 05/10/2026 — compatibilité : les mêmes vérifications sous
// WebKit (moteur de Safari, sur Mac et iPhone). Chromium (Chrome, Edge,
// navigateur d'Android) est couvert par le reste de la campagne. La connexion
// sous WebKit ne se teste pas en local : il refuse les cookies « Secure » en
// HTTP (WEB-020) ; elle se vérifie en HTTPS.
//   pnpm --filter web test:audit --project webkit

test('NAV-001 @webkit parcours visiteur : accueil, recherche, fiche, sans erreur ni débordement', async ({ page }) => {
  const d = lire();
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && erreurs.push(m.text()));
  for (const largeur of [390, 1280]) {
    await page.setViewportSize({ width: largeur, height: 860 });
    for (const chemin of ['/', '/recherche?q=d%C3%A9corateur', `/prestataires/${d.fiches.A}`, '/devenir-prestataire', '/confidentialite']) {
      await page.goto(chemin, { waitUntil: 'load' });
      // On laisse finir les préchargements de Next.js, comme une personne qui lit la
      // page : changer de page plus tôt les annule, et Safari note certaines annulations
      // comme des erreurs « access control checks » (diagnostic du 05/10/2026 : aucune
      // erreur ni requête en échec quand ils se terminent).
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1').first()).toBeVisible();
      const deborde = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(deborde, `${chemin} à ${largeur} px`).toBeLessThanOrEqual(0);
    }
  }
  expect(erreurs).toEqual([]);
});

test('NAV-002 @webkit mot de passe : afficher, masquer, valeur conservée', async ({ page }) => {
  await page.goto('/connexion');
  const champ = page.locator('.mot-de-passe input');
  await champ.fill('Safari-Test-1');
  await page.locator('.mot-de-passe button.oeil').click();
  await expect(champ).toHaveAttribute('type', 'text');
  await page.locator('.mot-de-passe button.oeil').click();
  await expect(champ).toHaveAttribute('type', 'password');
  await champ.press('End');
  await champ.pressSequentially('X');
  await expect(champ).toHaveValue('Safari-Test-1X');
});

test('NAV-003 @webkit CAPTCHA : le jeton accompagne la connexion', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByPlaceholder('vous@exemple.sn').fill('personne@audit.test');
  await page.getByPlaceholder('Votre mot de passe').fill('Inexistant1');
  const appel = page.waitForRequest((r) => r.url().includes('/auth/v1/token') && r.method() === 'POST');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  expect((await appel).postDataJSON()?.gotrue_meta_security?.captcha_token).toBe('XXXX.DUMMY.TOKEN.XXXX');
});

test('NAV-004 @webkit hors ligne : le bandeau paraît et disparaît', async ({ page, context }) => {
  await page.goto('/recherche');
  const bandeau = page.getByRole('status').filter({ hasText: 'Hors ligne' });
  await context.setOffline(true);
  await expect(bandeau).toBeVisible();
  await context.setOffline(false);
  await expect(bandeau).toHaveCount(0);
});
