import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { choixCookiesFait } from './consentement';

/** Un client ouvre un litige → l'équipe ajoute une note interne puis tranche → le client voit la décision. */
test('litige : ouverture, examen, décision', async ({ page, browser }) => {
  const d = lire();
  // La réservation de test a eu lieu : terminée (état posé par le serveur).
  const s = service();
  const hier = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  await s.from('reservations').update({ statut: 'terminee', date_evenement: hier }).eq('id', d.reservationLitige);

  await seConnecter(page, d.comptes.client, `/litiges/nouveau?reservation=${d.reservationLitige}`);
  await page.getByLabel('Motif').selectOption('qualite');
  await page.getByLabel('Que s’est-il passé ?').fill('Prestation incomplète, finitions absentes (E2E)');
  await page.getByRole('button', { name: 'Ouvrir le litige' }).click();
  await expect(page).toHaveURL(/\/litiges\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Qualité insuffisante' })).toBeVisible();
  const adresse = page.url();

  const contexte = await browser.newContext({ storageState: choixCookiesFait });
  const admin = await contexte.newPage();
  await seConnecter(admin, d.comptes.super);
  await admin.getByRole('link', { name: /Litiges à traiter/ }).click();
  // Le lien de ce litige-ci : la liste montre les plus anciens d'abord, et un
  // litige resté d'une autre campagne passerait devant.
  await admin.locator(`a[href="/admin/litiges/${adresse.split('/').pop()}"]`).click();
  // Première ouverture de ce détail admin : laisser finir sa compilation en développement.
  await expect(admin.getByText('Prestation incomplète, finitions absentes (E2E)')).toBeVisible({ timeout: 30_000 });
  await admin.getByLabel('Note interne seulement').check();
  await admin.getByLabel('Note interne (invisible des parties)').fill('Vérifier le devis (note interne E2E)');
  await admin.getByRole('button', { name: 'Envoyer' }).click();
  await expect(admin.getByText('Vérifier le devis (note interne E2E)')).toBeVisible();

  await admin.getByRole('button', { name: 'Résoudre' }).click();
  const dialogue = admin.getByRole('dialog', { name: 'Résoudre ce litige ?' });
  await dialogue.getByLabel('Remboursement proposé (FCFA, facultatif)').fill('10000');
  await dialogue.getByLabel('Raison (obligatoire)').fill('Remise partielle accordée (E2E)');
  await dialogue.getByRole('button', { name: 'Confirmer' }).click();
  await expect(admin.locator('.entete-page .statut.litige-resolu')).toBeVisible();
  await expect(admin.getByText('Litige résolu')).toBeVisible();
  await contexte.close();

  await page.goto(adresse);
  await expect(page.getByText('Remise partielle accordée (E2E)').first()).toBeVisible();
  await expect(page.getByText(/Remboursement proposé/)).toBeVisible();
  await expect(page.getByText('Vérifier le devis (note interne E2E)')).toHaveCount(0);
  await expect(page.getByText('Ce litige est clos.')).toBeVisible();
});
