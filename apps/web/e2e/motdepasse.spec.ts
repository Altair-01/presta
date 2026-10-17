import { execSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { baseLocale, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/**
 * Changer son mot de passe depuis une session ouverte. Le serveur (réglage
 * « Secure password change ») exige un code envoyé par e-mail quand la session
 * a plus de 24 h ; une session récente, comme celle d'un lien « mot de passe
 * oublié », s'en passe. Comptes jetables, supprimés à la fin.
 */

const MAILPIT = 'http://127.0.0.1:54324';

async function compteJetable() {
  const email = `e2e-mdp-${Date.now()}@audit.test`;
  const motDePasse = `E2e-${crypto.randomUUID()}A1`;
  const { data, error } = await service().auth.admin.createUser({
    email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'E2E mot de passe', role: 'client' },
  });
  if (error) throw error;
  return { id: data.user.id, email, motDePasse };
}

/** Recule de 25 h le début des sessions du compte, dans la base locale. */
function vieillirSessions(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('identifiant inattendu');
  execSync(
    `docker exec supabase_db_presta psql -U postgres -c "update auth.sessions set created_at = now() - interval '25 hours' where user_id = '${id}'"`,
  );
}

/** Le code du dernier e-mail reçu à cette adresse (boîte de la base locale). */
async function dernierCode(email: string) {
  for (let essai = 0; essai < 20; essai++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`);
    const { messages } = (await r.json()) as { messages: { ID: string }[] };
    if (messages.length) {
      const m = (await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json()) as { HTML: string };
      const code = m.HTML.match(/>\s*(\d{6})\s*</)?.[1];
      if (code) return code;
    }
    await new Promise((fin) => setTimeout(fin, 500));
  }
  throw new Error(`Aucun code reçu à ${email}`);
}

async function saisirNouveau(page: Page, valeur: string) {
  await page.goto('/nouveau-mot-de-passe');
  await page.getByLabel('Nouveau mot de passe').fill(valeur);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
}

async function connexionAcceptee(email: string, motDePasse: string) {
  const b = baseLocale();
  const client = createClient(b.url, b.anon, { auth: { persistSession: false } });
  return !(await client.auth.signInWithPassword({ email, password: motDePasse })).error;
}

test('session de plus de 24 h : le changement de mot de passe demande un code', async ({ page }) => {
  const compte = await compteJetable();
  const nouveau = `E2e-${crypto.randomUUID()}B2`;
  try {
    await seConnecter(page, compte, '/compte');
    vieillirSessions(compte.id);

    await saisirNouveau(page, nouveau);
    await expect(page.getByRole('status').filter({ hasText: 'nous venons d’envoyer un code' })).toBeVisible();
    const champ = page.getByLabel('Code reçu par e-mail');
    await expect(champ).toBeFocused();

    // Un mauvais code est refusé, et le mot de passe ne change pas.
    const code = await dernierCode(compte.email);
    await champ.fill(code === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.getByText('Code incorrect ou expiré.')).toBeVisible();
    expect(await connexionAcceptee(compte.email, compte.motDePasse)).toBe(true);

    await champ.fill(code);
    await page.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.getByRole('heading', { name: 'Mot de passe modifié' })).toBeVisible();
    await page.getByRole('button', { name: 'Aller à l’accueil' }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(await connexionAcceptee(compte.email, nouveau)).toBe(true);
    expect(await connexionAcceptee(compte.email, compte.motDePasse)).toBe(false);
  } finally {
    await service().auth.admin.deleteUser(compte.id);
  }
});

test('session récente : le mot de passe change sans code', async ({ page }) => {
  const compte = await compteJetable();
  const nouveau = `E2e-${crypto.randomUUID()}C3`;
  try {
    await seConnecter(page, compte, '/compte');
    await saisirNouveau(page, nouveau);
    await expect(page.getByRole('heading', { name: 'Mot de passe modifié' })).toBeVisible();
    await expect(page.getByLabel('Code reçu par e-mail')).toHaveCount(0);
    expect(await connexionAcceptee(compte.email, nouveau)).toBe(true);
  } finally {
    await service().auth.admin.deleteUser(compte.id);
  }
});
