import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';
import { choixCookiesFait } from './consentement';

/**
 * Parcours de la mission : connexion admin → tableau de bord → prestataire en
 * attente → dossier → pièces → validation → journal → prestataire actif.
 */
test('valider un prestataire, de bout en bout', async ({ page, browser }) => {
  const d = lire();
  await seConnecter(page, d.comptes.ops);
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();

  await page.getByRole('link', { name: /Dossiers de prestataires à examiner/ }).click();
  await expect(page).toHaveURL(/verification=soumise/);
  await page.getByRole('link', { name: d.nomFiche }).click();
  await expect(page.getByText(/Dossier à examiner, envoyé le/)).toBeVisible();

  await page.getByRole('tab', { name: /Documents/ }).click();
  // La carte NINEA / RCCM a aussi son bouton « Afficher » : on vise celui des pièces.
  await page.getByRole('tabpanel', { name: /Documents/ }).getByRole('button', { name: 'Afficher (consultation tracée)' }).click();
  await expect(page.getByRole('img', { name: 'Pièce d’identité (recto)' })).toBeVisible();

  await page.getByRole('button', { name: 'Valider le dossier' }).click();
  const dialogue = page.getByRole('dialog', { name: 'Valider ce prestataire ?' });
  await dialogue.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('✓ Vérifié').first()).toBeVisible();
  await expect(page.getByText(/Dossier à examiner, envoyé le/)).toHaveCount(0);

  // Le Super Admin retrouve l'action dans le journal.
  const autre = await browser.newContext({ storageState: choixCookiesFait });
  const admin = await autre.newPage();
  await seConnecter(admin, d.comptes.super, '/admin/journal');
  await admin.getByLabel('Action').selectOption('prestataire.valider');
  await expect(admin.getByRole('cell', { name: /Prestataire validé/ }).first()).toBeVisible();
  await admin.getByLabel('Action').selectOption('document.consulter');
  await expect(admin.getByRole('cell', { name: /Pièce de vérification consultée/ }).first()).toBeVisible();
  await autre.close();

  // Et la fiche est de nouveau trouvable par les clients.
  await page.goto(`/recherche?q=${encodeURIComponent(d.nomFiche)}`);
  await expect(page.getByText(d.nomFiche).first()).toBeVisible();
});
