import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

/** Demande créée par un client → visible par l'équipe → acompte vérifié → trace d'audit. */
test('suivre une réservation et l’annuler avec une raison', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, '/admin/reservations');
  await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).fill(d.reservation.slice(0, 8));
  await expect(page).toHaveURL(new RegExp(`q=${d.reservation.slice(0, 8)}`));
  const ligne = page.getByRole('link', { name: `#${d.reservation.slice(0, 8)}` });
  await expect(ligne).toBeVisible();
  await ligne.click();

  await expect(page.getByRole('heading', { name: `Réservation #${d.reservation.slice(0, 8)}` })).toBeVisible();
  await expect(page.getByText('Pas d’acompte déclaré').first()).toBeVisible();
  await expect(page.getByText(/ces montants sont déclaratifs/)).toBeVisible();
  // Le message joint à la demande s'affiche ; le contenu de la conversation, jamais.
  await expect(page.getByText('Demande E2E')).toBeVisible();

  await page.getByRole('button', { name: 'Annuler la réservation' }).click();
  const dialogue = page.getByRole('dialog', { name: 'Annuler cette réservation ?' });
  await dialogue.getByRole('button', { name: 'Annuler la réservation' }).click();
  await expect(dialogue.getByRole('alert')).toContainText('Indiquez une raison');
  await dialogue.getByLabel('Raison (obligatoire)').fill('Doublon signalé par le client (E2E)');
  await dialogue.getByRole('button', { name: 'Annuler la réservation' }).click();
  await expect(page.locator('.entete-page .statut.annulee')).toBeVisible();
  await expect(page.getByText('Réservation annulée par l’équipe')).toBeVisible();
  await expect(page.getByText('« Doublon signalé par le client (E2E) »')).toBeVisible();
});

test('suspendre puis réactiver un client', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super, `/admin/utilisateurs/${d.comptes.client.id}`);
  await page.getByRole('button', { name: 'Suspendre' }).click();
  const dialogue = page.getByRole('dialog', { name: 'Suspendre ce compte ?' });
  await dialogue.getByLabel('Raison (obligatoire)').fill('Comportement signalé (E2E)');
  await dialogue.getByRole('button', { name: 'Suspendre' }).click();
  await expect(page.locator('.entete-page .statut.suspendu')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Compte suspendu' })).toBeVisible();

  await page.getByRole('button', { name: 'Réactiver' }).click();
  await page.getByRole('dialog', { name: 'Réactiver ce compte ?' }).getByRole('button', { name: 'Réactiver' }).click();
  await expect(page.locator('.entete-page .statut.actif')).toBeVisible();
});
