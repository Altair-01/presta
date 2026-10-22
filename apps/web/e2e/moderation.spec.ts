import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';
import { choixCookiesFait } from './consentement';

/** Un client signale une fiche → file de modération → examen → action → journal. */
test('signaler une fiche, puis la traiter en modération', async ({ page, browser }) => {
  const d = lire();

  // Le client signale.
  await seConnecter(page, d.comptes.client, `/prestataires/${d.fiche2}`);
  await page.getByRole('button', { name: 'Signaler cette fiche' }).click();
  const dialogue = page.getByRole('dialog', { name: 'Signaler' });
  await dialogue.getByLabel('Arnaque ou tentative de fraude').check();
  await dialogue.getByLabel('Précisions (facultatif)').fill('Demande un paiement hors plateforme (E2E)');
  await dialogue.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByRole('heading', { name: 'Merci' })).toBeVisible();

  // L'équipe le voit dans les actions requises, puis dans la file.
  const contexte = await browser.newContext({ storageState: choixCookiesFait });
  const admin = await contexte.newPage();
  await seConnecter(admin, d.comptes.super);
  await admin.getByRole('link', { name: /Signalements graves à traiter/ }).click();
  await expect(admin).toHaveURL(/\/admin\/moderation/);
  await admin.getByRole('row').filter({ hasText: d.nomFiche2 }).getByRole('link', { name: 'Arnaque ou tentative de fraude' }).click();
  await expect(admin.getByText('Demande un paiement hors plateforme (E2E)')).toBeVisible();

  // Action sur le compte visé, puis décision.
  await admin.getByRole('button', { name: 'Suspendre' }).click();
  const suspension = admin.getByRole('dialog', { name: 'Suspendre ce prestataire ?' });
  await suspension.getByLabel('Raison (obligatoire)').fill('Fraude signalée, en attente d’enquête (E2E)');
  await suspension.getByRole('button', { name: 'Suspendre' }).click();
  await expect(admin.locator('.statut.suspendu').first()).toBeVisible();

  await admin.getByRole('button', { name: 'Marquer traité' }).click();
  const decision = admin.getByRole('dialog', { name: 'Marquer ce signalement comme traité ?' });
  await decision.getByLabel('Raison (obligatoire)').fill('Compte suspendu pendant l’enquête (E2E)');
  await decision.getByRole('button', { name: 'Confirmer' }).click();
  await expect(admin.locator('.entete-page .statut.sig-traite')).toBeVisible();
  await expect(admin.getByText('Signalement traité')).toBeVisible();

  // La fiche suspendue n'est plus trouvable.
  await admin.goto(`/recherche?q=${encodeURIComponent(d.nomFiche2)}`);
  await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(admin.locator(`a[href="/prestataires/${d.fiche2}"]`)).toHaveCount(0);

  // Le journal garde la trace des deux actions.
  await admin.goto('/admin/journal?action=signalement.traite');
  await expect(admin.getByRole('cell', { name: /Signalement traité/ }).first()).toBeVisible();
  await admin.goto('/admin/journal?action=compte.suspendre');
  await expect(admin.getByRole('cell', { name: /Compte suspendu/ }).first()).toBeVisible();
  await contexte.close();
});
