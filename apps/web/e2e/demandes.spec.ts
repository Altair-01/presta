import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/**
 * Demande restée sans réponse dont la date est passée (audit fonctionnel du 27/10/2026,
 * docs/product, lot P0-2) : le prestataire ne se voit plus proposer « Confirmer » (le serveur
 * refuserait), elle ne compte plus parmi les demandes à traiter, et « Refuser » la clôt.
 */
test('demande à date passée : plus de « Confirmer », « Refuser » la clôt', async ({ page }) => {
  const d = lire();
  const s = service();
  const client = { email: `passee-${Date.now()}@audit.test`, motDePasse: `Passee-${Date.now()}A1` };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Date Passée E2E', role: 'client' },
  });
  if (eC) throw eC;
  const clientId = cree.user.id;
  // Une demande valide, puis sa date recule à hier (une demande ne se crée pas dans le passé).
  const demain = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const hier = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: clientId, prestataire_id: d.fiche2, date_evenement: demain, message: 'Date passée E2E' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  const { error: eDate } = await s.from('reservations').update({ date_evenement: hier }).eq('id', resa!.id);
  if (eDate) throw eDate;

  try {
    await seConnecter(page, d.comptes.presta2, '/reservations');
    // Réservations s'ouvre sur « Mon activité » pour un prestataire (D6) : la liste est à côté.
    await page.getByRole('button', { name: 'Réservations', exact: true }).click();
    const carte = page.locator('article.carte', { hasText: 'Client Date Passée E2E' });
    await expect(carte.getByText('Date passée sans réponse · refusez la demande pour la clore')).toBeVisible();
    await expect(carte.getByRole('link', { name: 'Confirmer / Refuser' })).toHaveCount(0);

    await page.goto(`/messages/${resa!.conversation_id}`);
    await expect(page.getByText('La date de cette demande est passée : elle ne peut plus être confirmée.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmer', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Refuser' }).click();
    await expect
      .poll(async () => (await s.from('reservations').select('statut').eq('id', resa!.id).single()).data?.statut)
      .toBe('refusee');
  } finally {
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(clientId);
  }
});

/** Lot P1-1 : l'historique certifié se lit depuis le fil, par le client comme par le prestataire. */
test('historique : le client et le prestataire lisent les étapes de la réservation', async ({ page }) => {
  const d = lire();
  const s = service();
  const client = { email: `historique-${Date.now()}@audit.test`, motDePasse: `Historique-${Date.now()}A1` };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Historique E2E', role: 'client' },
  });
  if (eC) throw eC;
  const demain = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: cree.user.id, prestataire_id: d.fiche2, date_evenement: demain, message: 'Historique E2E' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  try {
    await seConnecter(page, d.comptes.presta2, `/messages/${resa!.conversation_id}`);
    await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect.poll(async () => (await s.from('reservations').select('statut').eq('id', resa!.id).single()).data?.statut).toBe('confirmee');
    await page.getByText('Historique de la réservation').click();
    await expect(page.getByText('Demande envoyée')).toBeVisible();
    await expect(page.getByText('Réservation confirmée')).toBeVisible();
    await expect(page.getByText(/empreinte [0-9a-f]{4} [0-9a-f]{4}/).first()).toBeVisible();
  } finally {
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(cree.user.id);
  }
});

/** Lot P1-2 : « Mon activité » ouvre Réservations pour un prestataire, sur ses vraies demandes. */
test('mon activité : la demande à traiter est en tête, et mène au fil', async ({ page }) => {
  const d = lire();
  const s = service();
  const client = { email: `activite-${Date.now()}@audit.test`, motDePasse: `Activite-${Date.now()}A1` };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Activité E2E', role: 'client' },
  });
  if (eC) throw eC;
  const dans = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: cree.user.id, prestataire_id: d.fiche2, date_evenement: dans, message: 'Activité E2E' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  try {
    await seConnecter(page, d.comptes.presta2, '/reservations');
    await expect(page.getByRole('button', { name: 'Mon activité' })).toHaveAttribute('aria-pressed', 'true');
    const bloc = page.locator('section.bloc-activite', { hasText: 'À répondre' });
    await bloc.getByText('Client Activité E2E').click();
    await expect(page).toHaveURL(new RegExp(`/messages/${resa!.conversation_id}`));
    await page.goto('/reservations');
    await page.getByRole('button', { name: 'Réservations', exact: true }).click();
    await expect(page.getByText('Client Activité E2E')).toBeVisible();
  } finally {
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(cree.user.id);
  }
});

/** D4 : le prestataire voit le quartier ; l'adresse précise seulement après sa confirmation. */
test('adresse : le quartier avant confirmation, l’adresse après', async ({ page }) => {
  const d = lire();
  const s = service();
  const client = { email: `adresse-${Date.now()}@audit.test`, motDePasse: `Adresse-${Date.now()}A1` };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Adresse E2E', role: 'client' },
  });
  if (eC) throw eC;
  const dans = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: cree.user.id, prestataire_id: d.fiche2, date_evenement: dans, lieu: '14 rue Secrète E2E', zone: 'Mermoz' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  try {
    await seConnecter(page, d.comptes.presta2, `/messages/${resa!.conversation_id}`);
    await expect(page.getByText('Mermoz').first()).toBeVisible();
    await expect(page.getByText('communiquée à la confirmation')).toBeVisible();
    await expect(page.getByText('14 rue Secrète E2E')).toHaveCount(0);
    await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(page.getByText('14 rue Secrète E2E').first()).toBeVisible();
  } finally {
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(cree.user.id);
  }
});

/** Lot P1-3 (D5) : le prestataire propose un autre jour, le client l'accepte, la réservation bouge. */
test('report : proposé par le prestataire, accepté par le client', async ({ page, context }) => {
  const d = lire();
  const s = service();
  const client = { email: `report-${Date.now()}@audit.test`, motDePasse: `Report-${Date.now()}A1` };
  const { data: cree, error: eC } = await s.auth.admin.createUser({
    email: client.email,
    password: client.motDePasse,
    email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Report E2E', role: 'client' },
  });
  if (eC) throw eC;
  const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const { data: resa, error } = await s
    .from('reservations')
    .insert({ client_id: cree.user.id, prestataire_id: d.fiche2, date_evenement: jour(9), statut: 'confirmee', message: 'Report E2E' })
    .select('id, conversation_id')
    .single();
  if (error) throw error;
  try {
    await seConnecter(page, d.comptes.presta2, `/messages/${resa!.conversation_id}`);
    await page.getByRole('button', { name: 'Proposer un autre créneau' }).click();
    await page.getByLabel('Nouvelle date').fill(jour(11));
    await page.getByRole('button', { name: 'Envoyer la proposition' }).click();
    await expect(page.getByText('En attente de la réponse de l’autre partie.')).toBeVisible();

    await context.clearCookies();
    await seConnecter(page, client, `/messages/${resa!.conversation_id}`);
    await page.getByRole('button', { name: 'Accepter le report' }).click();
    await expect
      .poll(async () => (await s.from('reservations').select('date_evenement').eq('id', resa!.id).single()).data?.date_evenement)
      .toBe(jour(11));
  } finally {
    await s.from('reservations').delete().eq('id', resa!.id);
    await s.auth.admin.deleteUser(cree.user.id);
  }
});
