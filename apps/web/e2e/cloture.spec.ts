import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';
import { choixCookiesFait } from './consentement';

/**
 * Clôture bilatérale (docs/cloture/analyse.md) : le prestataire déclare la
 * prestation terminée, le client la confirme depuis sa liste, la réservation
 * se clôture ; l'équipe voit un dossier intact et une chaîne intacte.
 */
test('clôture : le prestataire déclare, le client confirme, l’équipe voit le dossier', async ({ page, browser }) => {
  const d = lire();
  const s = service();
  // Un client à lui, pour une conversation sans autre demande en cours (la réponse
  // à une demande passe avant la déclaration). Adresse de test : aucun e-mail ne part.
  const client = { email: `cloture-${Date.now()}@audit.test`, motDePasse: `Cloture-${Date.now()}A1`, id: '' };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Clôture E2E', role: 'client' },
  });
  if (eC) throw eC;
  client.id = cree.user.id;
  // Une réservation confirmée, à la date du jour : le prestataire peut déclarer dès le jour même.
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: client.id, prestataire_id: d.fiche2, date_evenement: aujourdhui, statut: 'confirmee', message: 'Clôture E2E' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  const etat = async () =>
    (await s.from('reservations').select('statut, etat_prestation, etat_cloture').eq('id', resa!.id).single()).data;

  try {
    // Le prestataire déclare, après avoir lu ce qu'il engage.
    await seConnecter(page, d.comptes.presta2, `/messages/${resa!.conversation_id}`);
    await page.getByRole('button', { name: 'Déclarer la prestation terminée' }).click();
    await expect(page.getByText('vous confirmez que les services prévus ont été exécutés')).toBeVisible();
    await page.getByRole('button', { name: 'Déclarer', exact: true }).click();
    await expect(page.getByText(/Prestation déclarée terminée\. Le client a jusqu’au/)).toBeVisible();
    await expect.poll(async () => (await etat())?.etat_prestation).toBe('declaree_terminee');

    // Le client confirme depuis sa liste, récapitulatif et engagement sous les yeux.
    const contexte = await browser.newContext({ storageState: choixCookiesFait });
    const pageClient = await contexte.newPage();
    await seConnecter(pageClient, client, '/reservations');
    await pageClient.getByRole('link', { name: 'Confirmer la prestation' }).click();
    await expect(pageClient).toHaveURL(new RegExp(`/messages/${resa!.conversation_id}\\?reservation=${resa!.id}$`));
    await pageClient.getByRole('button', { name: 'Confirmer la prestation' }).click();
    await expect(pageClient.getByText('vous reconnaissez que la prestation indiquée a été réalisée')).toBeVisible();
    await pageClient.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect.poll(async () => JSON.stringify(await etat())).toBe(
      JSON.stringify({ statut: 'terminee', etat_prestation: 'validee', etat_cloture: 'cloturee' }),
    );
    const { data: dossier } = await s.from('clotures').select('identifiant, hash_paquet').eq('reservation_id', resa!.id).single();
    expect(dossier?.identifiant).toMatch(/^CL-\d{8}-[0-9A-F]{12}$/);
    await contexte.close();

    // L'équipe voit la clôture, le dossier intact, la chaîne intacte.
    const contexteEquipe = await browser.newContext({ storageState: choixCookiesFait });
    const equipe = await contexteEquipe.newPage();
    await seConnecter(equipe, d.comptes.super, `/admin/reservations/${resa!.id}`);
    await expect(equipe.getByRole('heading', { name: 'Dossier de clôture' })).toBeVisible();
    await expect(equipe.getByText(dossier!.identifiant)).toBeVisible();
    await expect(equipe.getByText('Intact', { exact: true })).toBeVisible();
    await expect(equipe.getByText('Chaîne intacte')).toBeVisible();
    await contexteEquipe.close();
  } finally {
    // La réservation emporte son historique et son dossier (clé de service seulement),
    // le compte jetable sa conversation et ses notifications.
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(client.id);
  }
});
