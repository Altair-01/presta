import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/** Comptes jetables sur la base locale de CI uniquement. */
async function clientJetable() {
  const s = service();
  const suffixe = Date.now();
  const compte = { email: `signaux-${suffixe}@audit.test`, motDePasse: `Signaux-${suffixe}A1`, id: '' };
  const { data, error } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse, email_confirm: true,
    user_metadata: { telephone: numeroTest(), nom_complet: 'Client Signaux E2E', role: 'client' } });
  if (error) throw error;
  compte.id = data.user.id;
  return { s, compte };
}

test('alertes : arrivée en direct et échec de lecture sans faux acquittement', async ({ page }) => {
  const { s, compte } = await clientJetable();
  try {
    await seConnecter(page, compte, '/');
    const cloche = page.locator('header').getByRole('link', { name: /^Notifications/ });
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
    await expect(page.getByText('Lecture non enregistrée. Réessayez.', { exact: true })).toBeVisible();
    await expect(alerte).toHaveAttribute('data-nouveau', 'true');
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications non lues : 1');
    await page.unroute('**/rest/v1/notifications?**', bloquer);
    await alerte.click();
    await expect(alerte).toHaveAttribute('data-nouveau', 'false');
    await expect(cloche).toHaveAttribute('aria-label', 'Notifications');
  } finally { await s.auth.admin.deleteUser(compte.id); }
});

test('contexte : une réservation future ne reprend pas la clôture d’une autre', async ({ page }) => {
  const { s, compte } = await clientJetable();
  const d = lire();
  const ids: string[] = [];
  try {
    const date = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await s.from('reservations').insert([
      { client_id: compte.id, prestataire_id: d.fiche2, date_evenement: date(0), statut: 'confirmee', message: 'E2E aujourd’hui' },
      { client_id: compte.id, prestataire_id: d.fiche2, date_evenement: date(30), statut: 'confirmee', message: 'E2E future' },
    ]).select('id, conversation_id, date_evenement');
    if (error) throw error;
    ids.push(...data!.map((r) => r.id));
    const future = data!.find((r) => r.date_evenement === date(30))!;
    await seConnecter(page, d.comptes.presta2, `/messages/${future.conversation_id}?reservation=${future.id}`);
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
  }
});
