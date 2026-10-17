import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

const MAILPIT = 'http://127.0.0.1:54324';

/** Le lien de confirmation reçu à cette adresse (Mailpit, base locale). */
async function lien(adresse: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${adresse}`)}&limit=10`);
    const { messages } = (await r.json()) as { messages: { ID: string; To: { Address: string }[] }[] };
    // La recherche de Mailpit n'est pas exacte : « …-123@ » trouve aussi « …-nouvelle-123@ ».
    const exact = messages.find((x) => x.To.some((d) => d.Address === adresse));
    if (exact) {
      const m = (await (await fetch(`${MAILPIT}/api/v1/message/${exact.ID}`)).json()) as { HTML: string };
      const href = m.HTML.match(/href="([^"]*\/verify\?[^"]*)"/)?.[1];
      if (href) return href.replace(/&amp;/g, '&');
    }
    await new Promise((fin) => setTimeout(fin, 500));
  }
  throw new Error(`Aucun lien reçu à ${adresse}`);
}

/**
 * Changer d'adresse e-mail (ANO-042) : mot de passe actuel exigé, puis un lien
 * à l'ancienne adresse et un à la nouvelle. Supabase Auth en local (v2.197)
 * valide dès le premier lien ouvert : c'est pourquoi le mot de passe est
 * demandé. En ligne, avec « Secure email change », il peut falloir les deux.
 */
test('adresse e-mail : mot de passe exigé, puis changée par les liens reçus', async ({ page }) => {
  const t0 = Date.now();
  const ancienne = `e2e-adresse-${t0}@audit.test`;
  const nouvelle = `e2e-adresse-nouvelle-${t0}@audit.test`;
  const motDePasse = `E2e-${crypto.randomUUID()}A1`;
  const s = service();
  const { data, error } = await s.auth.admin.createUser({
    email: ancienne, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'E2E adresse', role: 'client' },
  });
  if (error) throw error;
  try {
    await seConnecter(page, { email: ancienne, motDePasse }, '/compte');
    await page.getByRole('button', { name: /^Adresse e-mail/ }).click();
    await page.getByLabel('Nouvelle adresse e-mail').fill(ancienne);
    await page.getByRole('button', { name: 'Envoyer les liens' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'C’est déjà l’adresse de votre compte.' })).toBeVisible();
    await page.getByLabel('Nouvelle adresse e-mail').fill(nouvelle);
    await page.getByLabel('Mot de passe actuel').fill('Pas-le-bon-1');
    await page.getByRole('button', { name: 'Envoyer les liens' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Mot de passe incorrect.' })).toBeVisible();
    expect((await s.auth.admin.getUserById(data.user.id)).data.user?.new_email).toBeFalsy();

    await page.getByLabel('Mot de passe actuel').fill(motDePasse);
    await page.getByRole('button', { name: 'Envoyer les liens' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Changement en attente' })).toContainText(nouvelle);

    await page.goto(await lien(ancienne));
    await expect(page).toHaveURL(/\/compte\?adresse=confirmee/);
    if ((await s.auth.admin.getUserById(data.user.id)).data.user?.email !== nouvelle) await page.goto(await lien(nouvelle));
    await expect.poll(async () => (await s.auth.admin.getUserById(data.user.id)).data.user?.email).toBe(nouvelle);
  } finally {
    await s.auth.admin.deleteUser(data.user.id);
  }
});
