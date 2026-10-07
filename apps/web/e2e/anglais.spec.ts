import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

/**
 * En anglais, le formulaire de réservation d'une prestation tirée d'un modèle
 * de métier est entièrement en anglais : titre resté celui du métier,
 * questions, aides, choix, options, durée et heures.
 */
test('réservation en anglais : modèle de métier, durée et heures', async ({ page, baseURL }) => {
  const d = lire();
  const adresse = `/prestataires/${d.fiche2}/reserver?prestation=${d.prestationModele}`;
  await seConnecter(page, d.comptes.client, adresse);
  await page.context().addCookies([{ name: 'langue', value: 'en', url: baseURL! }]);
  await page.reload();

  await expect(page.getByRole('heading', { level: 1, name: 'Hairdresser' })).toBeVisible();
  await expect(page.getByText('1 h 30 min').first()).toBeVisible();
  const domicile = page.locator('label.bascule', { hasText: 'At home' });
  await expect(domicile).toBeVisible();
  await expect(domicile).toContainText('Otherwise, at the salon');
  await expect(page.getByText('Hair length')).toBeVisible();
  for (const choix of ['Short', 'Medium', 'Long']) await expect(page.getByRole('button', { name: choix, exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^Treatment \+ 5,000 FCFA/ })).toBeVisible();
  for (const francais of ['Longueur des cheveux', 'Courts', 'Mi-longs', 'À domicile', 'Sinon, au salon', 'Soin', 'Coiffeuse'])
    await expect(page.getByText(francais, { exact: true })).toHaveCount(0);

  // Un jour libre à venir (aujourd'hui peut n'avoir plus d'heure) : les heures
  // s'écrivent « 14:00 », jamais « 14h00 ». En fin de mois, il se trouve le mois suivant.
  const calendrier = page.locator('.calendrier .jours');
  await expect(calendrier).toHaveAttribute('aria-busy', 'false');
  if ((await page.locator('button.libre').count()) < 2) await page.getByRole('button', { name: 'Next month' }).click();
  await page.locator('button.libre').nth(1).click();
  const heures = page.getByRole('button', { name: /^\d{2}:\d{2}$/ });
  await expect(heures.first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^\d{1,2}h\d{2}$/ })).toHaveCount(0);
});

/**
 * En anglais, chaque paramètre de l'admin a son libellé anglais : la base n'en
 * garde qu'un, en français, et la page le remplace par clé. Le délai de
 * confirmation de la clôture s'est affiché en français (07/10/2026).
 */
test('paramètres de l’admin en anglais : aucun libellé resté en français', async ({ page, baseURL }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/parametres');
  await page.context().addCookies([{ name: 'langue', value: 'en', url: baseURL! }]);
  await page.reload();

  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  for (const libelle of [
    'Provider response time to a request (hours)',
    'Pending requests from one customer to one provider',
    'Time for the customer to confirm a service declared completed (hours)',
  ])
    await expect(page.getByLabel(libelle)).toBeVisible();
  await expect(page.locator('label.champ', { hasText: /Délai|Demandes|Déconnexion|Durée|Échéance|Signalements/ })).toHaveCount(0);
});
