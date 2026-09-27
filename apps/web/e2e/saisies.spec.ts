import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

/** Les saisies invalides sont arrêtées avant d'atteindre la base, avec le bon message. */
test('saisies refusées avant l’envoi : paramètre, raison, équipe', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/parametres');

  const delai = page.getByLabel('Délai de réponse d’un prestataire à une demande (heures)');
  const enregistrer = delai.locator('xpath=ancestor::form').getByRole('button', { name: 'Enregistrer' });
  // Hors bornes : le navigateur bloque déjà le formulaire (min / max du champ).
  await delai.fill('500');
  await enregistrer.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Champ vidé : c'est le schéma partagé qui refuse.
  await delai.fill('');
  await enregistrer.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Valeur hors limites.' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await delai.fill('36');
  await enregistrer.click();
  const dialogue = page.getByRole('dialog', { name: 'Modifier ce paramètre ?' });
  await dialogue.getByLabel('Raison (obligatoire)').fill('abc');
  await dialogue.getByRole('button', { name: 'Modifier' }).click();
  await expect(dialogue.getByRole('alert')).toHaveText('Indiquez une raison (5 caractères au moins) : elle est conservée au journal.');
  await dialogue.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/admin/equipe');
  await page.getByLabel('E-mail du compte').fill('pas-une-adresse@');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  // Le navigateur refuse d'abord l'adresse (type="email") : rien n'est envoyé, aucune confirmation.
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('litige : saisie incomplète refusée avant l’envoi', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.client, `/litiges/nouveau?reservation=${d.reservationLitige}`);
  await page.getByRole('button', { name: 'Ouvrir le litige' }).click();
  // L'annonceur de route de Next porte aussi le rôle « alert » : on vise le message du formulaire.
  const erreur = page.locator('form').getByRole('alert');
  await expect(erreur).toHaveText('Choisissez un motif.');
  await page.getByLabel('Motif').selectOption('retard');
  await page.getByLabel('Que s’est-il passé ?').fill('Court');
  await page.getByRole('button', { name: 'Ouvrir le litige' }).click();
  await expect(erreur).toHaveText('Décrivez le problème en quelques phrases (10 caractères au moins).');
  await expect(page).toHaveURL(/\/litiges\/nouveau/);
});
