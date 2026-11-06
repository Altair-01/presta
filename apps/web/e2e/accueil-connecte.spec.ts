import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

async function compteJetable(role: 'client' | 'prestataire') {
  const s = service();
  const suffixe = crypto.randomUUID();
  const compte = { email: `accueil-${suffixe}@audit.test`, motDePasse: `Accueil-${suffixe}A1`, id: '' };
  const { data, error } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse,
    email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'Compte Accueil E2E', role } });
  if (error) throw error;
  compte.id = data.user.id;
  return compte;
}
async function ficheJetable(profil: string, verifie: boolean) {
  const s = service();
  const { data: cat, error: eCat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').limit(1).single();
  if (eCat) throw eCat;
  const { data, error } = await s.from('prestataires').insert({ profil_id: profil, category_id: cat!.id,
    nom_entreprise: 'Atelier Accueil E2E', ville: 'Dakar', verifie }).select('id').single();
  if (error) throw error;
  return data!.id;
}

// Jeux dédiés : un test de modération peut suspendre les comptes communs de la suite.
test('accueil client : le rendez-vous proche précède le lointain et disparaît à la déconnexion', async ({ page }) => {
  const s = service();
  const compte = await compteJetable('client');
  const prestataire = await compteJetable('prestataire');
  let ids: string[] = [];
  try {
    const fiche = await ficheJetable(prestataire.id, true);
    const date = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);
    const { data, error } = await s.from('reservations').insert([
      { client_id: compte.id, prestataire_id: fiche, date_evenement: date(30), statut: 'confirmee', message: 'Accueil lointain fictif' },
      { client_id: compte.id, prestataire_id: fiche, date_evenement: date(7), statut: 'confirmee', message: 'Accueil proche fictif' },
    ]).select('id, conversation_id, date_evenement');
    if (error) throw error;
    ids = data!.map((r) => r.id);
    const proche = data!.find((r) => r.date_evenement === date(7))!;
    await seConnecter(page, compte, '/');
    // Navigation après connexion : le serveur de développement peut encore compiler cette page.
    await expect(page.getByRole('heading', { name: 'Votre espace', exact: true })).toBeVisible({ timeout: 30_000 });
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
    await s.auth.admin.deleteUser(prestataire.id);
  }
});

test('accueil prestataire : zéro réservation ne masque pas la vérification de la fiche', async ({ page }) => {
  const s = service();
  const prestataire = await compteJetable('prestataire');
  try {
    await ficheJetable(prestataire.id, false);
    await seConnecter(page, prestataire, '/');
    await expect(page.getByRole('heading', { name: 'Mon activité', exact: true })).toBeVisible();
    await expect(page.getByText('Fiche non vérifiée', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Suivre ma vérification', exact: true })).toHaveAttribute('href', '/espace/verification');
    await expect(page.getByRole('link', { name: 'Voir toute mon activité', exact: true })).toHaveAttribute('href', '/reservations');
    await expect(page.getByRole('link', { name: 'Mes disponibilités', exact: true })).toHaveAttribute('href', '/espace/disponibilites');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  } finally { await s.auth.admin.deleteUser(prestataire.id); }
});
