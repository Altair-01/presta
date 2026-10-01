import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';

// Ce fichier passe avant moderation.spec.ts, qui masque la seconde fiche.

/**
 * Bloquer une personne depuis la conversation (exigence d'Apple pour les
 * messageries) : l'autre ne peut plus écrire ; le blocage se lève depuis Mon
 * compte.
 */
test('bloquer un client, puis le débloquer', async ({ page, browser }) => {
  const d = lire();
  const s = service();
  const { data: resa } = await s.from('reservations').select('conversation_id').eq('id', d.reservationLitige).single();
  const conversation = `/messages/${resa!.conversation_id}`;
  try {
    // Le prestataire bloque son client.
    await seConnecter(page, d.comptes.presta2, conversation);
    await page.getByRole('button', { name: 'Bloquer', exact: true }).click();
    const dialogue = page.getByRole('alertdialog');
    await expect(dialogue).toContainText('Bloquer');
    await dialogue.getByRole('button', { name: 'Bloquer', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Vous avez bloqué' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Message' })).toHaveCount(0);

    // Le client ne peut plus écrire.
    const autre = await browser.newPage();
    await seConnecter(autre, d.comptes.client, conversation);
    await autre.getByRole('textbox', { name: 'Message' }).fill('Bonjour ?');
    await autre.getByRole('button', { name: 'Envoyer' }).click();
    await expect(autre.getByText('Vous ne pouvez plus écrire dans cette conversation.')).toBeVisible();
    await autre.close();

    // Le blocage se lève depuis Mon compte.
    await page.goto('/compte');
    const section = page.locator('section').filter({ hasText: 'Personnes bloquées' });
    await expect(section).toContainText(`E2E client ${d.suffixe}`);
    await section.getByRole('button', { name: 'Débloquer' }).click();
    await expect(page.getByText('Personnes bloquées')).toHaveCount(0);
  } finally {
    await s.from('blocages').delete().eq('bloqueur_id', d.comptes.presta2.id);
  }
});
