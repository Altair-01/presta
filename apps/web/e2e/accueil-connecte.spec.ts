import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

// Jeu dédié pour prouver le tri avant limite et l'isolation de compte.
test('accueil client : le rendez-vous proche précède le lointain et un autre compte', async ({ page }) => {
  const s = service();
  const d = lire();
  const compte = { email: `accueil-${Date.now()}@audit.test`, motDePasse: `Accueil-${Date.now()}A1`, id: '' };
  const { data: utilisateur, error: erreurCompte } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse,
    email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'Client Accueil E2E', role: 'client' } });
  if (erreurCompte) throw erreurCompte;
  compte.id = utilisateur.user.id;
  let ids: string[] = [];
  try {
    const date = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await s.from('reservations').insert([
      { client_id: compte.id, prestataire_id: d.fiche2, date_evenement: date(30), statut: 'confirmee', hors_calendrier: true, message: 'Accueil lointain fictif' },
      { client_id: compte.id, prestataire_id: d.fiche2, date_evenement: date(7), statut: 'confirmee', hors_calendrier: true, message: 'Accueil proche fictif' },
    ]).select('id, conversation_id, date_evenement');
    if (error) throw error;
    ids = data!.map((r) => r.id);
    const proche = data!.find((r) => r.date_evenement === date(7))!;
    await seConnecter(page, compte, '/');
    await expect(page.getByRole('heading', { name: 'Votre espace', exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const lien = page.getByRole('link', { name: 'Ouvrir la réservation', exact: true });
    await expect(lien).toHaveAttribute('href', `/messages/${proche.conversation_id}?reservation=${proche.id}`);
    await lien.click();
    await expect(page).toHaveURL(new RegExp(`reservation=${proche.id}$`));
    await page.getByRole('button', { name: 'Mon compte', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Votre espace', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ouvrir la réservation', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Le bon prestataire');
  } finally {
    if (ids.length) await s.from('reservations').delete().in('id', ids);
    await s.auth.admin.deleteUser(compte.id);
  }
});

test('accueil prestataire : activité et planning accessibles avant le catalogue', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.presta, '/');
  await expect(page.getByRole('heading', { name: 'Mon activité', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voir toute mon activité', exact: true })).toHaveAttribute('href', '/reservations');
  await expect(page.getByRole('link', { name: 'Mes disponibilités', exact: true })).toHaveAttribute('href', '/espace/disponibilites');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});
