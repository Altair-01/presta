import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/** Comptes jetables sur la base locale de CI uniquement. */
async function compteJetable(role: 'client' | 'prestataire' = 'client') {
  const s = service();
  const suffixe = Date.now();
  const compte = { email: `signaux-${suffixe}@audit.test`, motDePasse: `Signaux-${suffixe}A1`, id: '' };
  const { data, error } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse, email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: role === 'client' ? 'Client Signaux E2E' : 'Prestataire Signaux E2E', role } });
  if (error) throw error;
  compte.id = data.user.id;
  return { s, compte };
}

test('alertes : arrivée en direct et échec de lecture sans faux acquittement', async ({ page }) => {
  const { s, compte } = await compteJetable();
  try {
    await seConnecter(page, compte, '/');
    const cloche = page.locator('header').getByRole('link', { name: /^Notifications/ });
    await expect(cloche).toHaveAttribute('aria-busy', 'false');
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications');
    const { error } = await s.from('notifications').insert({ destinataire_id: compte.id, type: 'securite', titre: 'Alerte E2E', corps: 'Essai fictif sans réservation.' });
    if (error) throw error;
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications non lues : 1');
    await cloche.click();
    const alerte = page.getByRole('button', { name: /Alerte E2E/ });
    await expect(alerte).toHaveAttribute('data-nouveau', 'true');
    const bloquer = async (route: import('@playwright/test').Route) => {
      if (route.request().method() === 'PATCH') await route.abort();
      else await route.continue();
    };
    await page.route('**/rest/v1/notifications?**', bloquer);
    await alerte.click();
    await expect(page.getByRole('status').filter({ hasText: 'Lecture non enregistrée. Réessayez.' })).toBeVisible();
    await expect(alerte).toHaveAttribute('data-nouveau', 'true');
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications non lues : 1');
    await page.unroute('**/rest/v1/notifications?**', bloquer);
    await alerte.click();
    await expect(alerte).toHaveAttribute('data-nouveau', 'false');
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications');
  } finally { await s.auth.admin.deleteUser(compte.id); }
});

test('contexte : une réservation future ne reprend pas la clôture d’une autre', async ({ page }) => {
  const { s, compte } = await compteJetable();
  const prestataire = await compteJetable('prestataire');
  const ids: string[] = [];
  try {
    const { data: cat, error: eCat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').limit(1).single();
    if (eCat) throw eCat;
    const { data: fiche, error: eFiche } = await s.from('prestataires').insert({ profil_id: prestataire.compte.id, category_id: cat!.id, nom_entreprise: 'Atelier Signaux E2E', ville: 'Dakar', verifie: true }).select('id').single();
    if (eFiche) throw eFiche;
    const date = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await s.from('reservations').insert([
      { client_id: compte.id, prestataire_id: fiche!.id, date_evenement: date(0), statut: 'confirmee', hors_calendrier: true, message: 'E2E aujourd’hui' },
      { client_id: compte.id, prestataire_id: fiche!.id, date_evenement: date(30), statut: 'confirmee', hors_calendrier: true, message: 'E2E future' },
    ]).select('id, conversation_id, date_evenement');
    if (error) throw error;
    ids.push(...data!.map((r) => r.id));
    const future = data!.find((r) => r.date_evenement === date(30))!;
    await seConnecter(page, prestataire.compte, `/messages/${future.conversation_id}?reservation=${future.id}`);
    await expect(page.getByRole('heading', { name: 'Client Signaux E2E' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Déclarer la prestation terminée' })).toHaveCount(0);
    await page.goto(`/messages/${future.conversation_id}?reservation=invalide`);
    await expect(page.getByText('Cette réservation n’est pas accessible dans cette conversation.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Déclarer la prestation terminée' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Afficher la conversation', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Déclarer la prestation terminée' })).toBeVisible();
  } finally {
    if (ids.length) await s.from('reservations').delete().in('id', ids);
    await s.auth.admin.deleteUser(compte.id);
    await s.auth.admin.deleteUser(prestataire.compte.id);
  }
});
