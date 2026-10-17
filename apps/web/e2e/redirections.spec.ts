import { expect, test } from '@playwright/test';
import { lire, service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/**
 * Où l'on arrive : après connexion, après un changement de mot de passe, avec
 * un lien d'e-mail périmé, et quand une page demande d'être connecté — on
 * revient toujours à la page voulue, paramètres compris.
 */

const MAILPIT = 'http://127.0.0.1:54324';

async function compteJetable() {
  const email = `e2e-redir-${Date.now()}@audit.test`;
  const motDePasse = `E2e-${crypto.randomUUID()}A1`;
  const { data, error } = await service().auth.admin.createUser({
    email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'E2E redirections', role: 'client' },
  });
  if (error) throw error;
  return { id: data.user.id, email, motDePasse };
}

/** Le lien du dernier e-mail reçu à cette adresse (boîte de la base locale). */
async function dernierLien(email: string) {
  for (let essai = 0; essai < 20; essai++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`);
    const { messages } = (await r.json()) as { messages: { ID: string }[] };
    if (messages.length) {
      const m = (await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json()) as { HTML: string };
      const lien = m.HTML.match(/href="(http[^"]*\/auth\/v1\/verify[^"]*)"/)?.[1];
      if (lien) return lien.replaceAll('&amp;', '&');
    }
    await new Promise((fin) => setTimeout(fin, 500));
  }
  throw new Error(`Aucun lien reçu à ${email}`);
}

test('mot de passe oublié : on revient à la page voulue, et le lien ne sert qu’une fois', async ({ page, browser }) => {
  const compte = await compteJetable();
  try {
    await page.goto('/connexion?retour=%2Ffavoris');
    await page.getByRole('link', { name: 'Mot de passe oublié' }).click();
    await expect(page).toHaveURL(/\/mot-de-passe-oublie\?retour=%2Ffavoris$/);
    await page.getByLabel('Adresse e-mail').fill(compte.email);
    await page.getByRole('button', { name: 'Envoyer le lien' }).click();
    await expect(page.getByText('Ouvrez le lien dans ce navigateur')).toBeVisible();

    const lien = await dernierLien(compte.email);
    await page.goto(lien);
    await expect(page).toHaveURL(/\/nouveau-mot-de-passe\?retour=%2Ffavoris$/);
    await page.getByLabel('Nouveau mot de passe').fill(`E2e-${crypto.randomUUID()}B2`);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('heading', { name: 'Mot de passe modifié' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page).toHaveURL(/\/favoris$/);

    // Le même lien, rouvert ailleurs : un message clair, pas un formulaire voué à l'échec.
    const ailleurs = await browser.newPage();
    await ailleurs.goto(lien);
    await expect(ailleurs.getByText('Ce lien ne fonctionne plus').first()).toBeVisible();
    await ailleurs.close();
  } finally {
    await service().auth.admin.deleteUser(compte.id);
  }
});

test('lien d’e-mail périmé : la page le dit', async ({ page }) => {
  await page.goto('/auth/callback?code=perime&suite=%2Fnouveau-mot-de-passe%3Fretour%3D%252Fcompte');
  await expect(page).toHaveURL(/\/mot-de-passe-oublie\?erreur=lien&retour=%2Fcompte$/);
  await expect(page.getByText('Ce lien ne fonctionne plus')).toBeVisible();

  await page.goto('/auth/callback?error=access_denied&error_code=otp_expired&suite=%2Freservations');
  await expect(page).toHaveURL(/\/connexion\?raison=lien&retour=%2Freservations$/);
  await expect(page.getByText('Ce lien ne fonctionne plus')).toBeVisible();

  await page.goto('/nouveau-mot-de-passe');
  await expect(page.getByRole('link', { name: 'Demander un nouveau lien' })).toBeVisible();
});

test('pages réservées : retour à la page demandée, paramètres compris', async ({ page }) => {
  await page.goto('/litiges/nouveau?reservation=abc');
  await expect(page).toHaveURL(/\/connexion\?retour=%2Flitiges%2Fnouveau%3Freservation%3Dabc$/);
  await page.goto('/admin/journal');
  await expect(page).toHaveURL(/\/connexion\?retour=%2Fadmin%2Fjournal$/);
  await page.goto('/espace/prestations');
  await expect(page).toHaveURL(/\/connexion\?retour=%2Fespace%2Fprestations$/);
  await page.goto('/compte');
  await expect(page).toHaveURL(/\/connexion\?retour=%2Fcompte$/);
});

test('connexion : l’accueil par défaut, la page voulue sinon, et plus de formulaire une fois connecté', async ({ page }) => {
  const d = lire();
  await page.goto('/connexion');
  await page.getByPlaceholder('vous@exemple.sn').fill(d.comptes.client.email);
  await page.getByPlaceholder('Votre mot de passe').fill(d.comptes.client.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/connexion?retour=%2Ffavoris');
  await expect(page).toHaveURL(/\/favoris$/);
  await page.goto('/inscription');
  await expect(page).toHaveURL(/\/$/);

  // Un compte client n'a pas d'espace prestataire : on lui explique comment en avoir un.
  await page.goto('/espace/fiche');
  await expect(page).toHaveURL(/\/devenir-prestataire$/);
  await expect(page.getByText('Votre compte actuel est un compte client')).toBeVisible();

  // « Mot de passe » dans Mon compte : on y reviendra.
  await page.goto('/compte');
  await expect(page.getByRole('link', { name: 'Mot de passe' })).toHaveAttribute('href', '/mot-de-passe-oublie?retour=%2Fcompte');
});

test('prestataire : l’espace s’ouvre', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.presta, '/espace/fiche');
  await expect(page).toHaveURL(/\/espace\/fiche$/);
});

test('notifications : chacune est lue quand on la clique, les autres restent signalées', async ({ page }) => {
  const d = lire();
  const s = service();
  const titres = [`Test lecture A ${Date.now()}`, `Test lecture B ${Date.now()}`];
  const { data: creees, error } = await s
    .from('notifications')
    .insert(titres.map((titre) => ({ destinataire_id: d.comptes.client.id, type: 'reservation_annulee', titre, corps: 'Client #ABCD a annulé sa demande.' })))
    .select('id, titre');
  if (error) throw error;
  const ids = creees!.map((n) => n.id);
  const idA = creees!.find((n) => n.titre === titres[0])!.id;
  const nonLues = async () => (await s.from('notifications').select('id').in('id', ids).is('lue_le', null)).data?.map((n) => n.id).sort();
  // Sans page où mener (pas de réservation), chacune est un bouton.
  const rangee = (titre: string) => page.getByRole('button', { name: new RegExp(titre) });
  try {
    await seConnecter(page, d.comptes.client, '/notifications');
    for (const titre of titres) await expect(rangee(titre)).toContainText('Nouveau.');
    // Ouvrir la page ne lit rien.
    await page.waitForTimeout(1000);
    expect(await nonLues()).toEqual([...ids].sort());

    // Cliquer A ne lit que A : B garde sa pastille.
    await rangee(titres[0]).click();
    await expect(rangee(titres[0])).not.toContainText('Nouveau.');
    await expect(rangee(titres[1])).toContainText('Nouveau.');
    await expect.poll(nonLues).toEqual(ids.filter((id) => id !== idA).sort());

    // « Tout marquer comme lu » solde le reste.
    await page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
    await expect(rangee(titres[1])).not.toContainText('Nouveau.');
    await expect.poll(nonLues).toEqual([]);
  } finally {
    await s.from('notifications').delete().in('id', ids);
  }
});
