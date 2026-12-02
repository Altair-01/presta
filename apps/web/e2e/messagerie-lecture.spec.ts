import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

/** Ces comptes et écritures n'existent que sur la base jetable du runner CI. */
async function preparer(nombre: number) {
  const s = service(); const ids: string[] = [];
  const suffixe = crypto.randomUUID();
  const client = { id: '', email: `fil-client-${suffixe}@audit.test`, motDePasse: `Fil-${suffixe}A1` };
  const prestataire = { id: '', email: `fil-presta-${suffixe}@audit.test`, motDePasse: `Fil-${suffixe}A1` };
  try {
    for (const [c, role] of [[client, 'client'], [prestataire, 'prestataire']] as const) {
      const { data, error } = await s.auth.admin.createUser({ email: c.email, password: c.motDePasse, email_confirm: true,
        user_metadata: { role, nom_complet: `Compte fil ${role}`, telephone: numeroTest() } });
      if (error) throw error; c.id = data.user.id; ids.push(c.id);
    }
    const { data: categorie, error: ec } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').limit(1).single();
    if (ec) throw ec;
    const { data: fiche, error: ef } = await s.from('prestataires').insert({ profil_id: prestataire.id, category_id: categorie!.id, nom_entreprise: 'Atelier Fil E2E', ville: 'Dakar', verifie: true }).select('id').single();
    if (ef) throw ef;
    const { data: r, error: er } = await s.from('reservations').insert({ client_id: client.id, prestataire_id: fiche!.id,
      date_evenement: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), statut: 'confirmee', message: 'Demande fictive du fil E2E' }).select('conversation_id').single();
    if (er) throw er;
    const fil = r!.conversation_id!;
    const date = new Date(Date.now() - 120_000).toISOString();
    const lignes = Array.from({ length: nombre }, (_, i) => ({ conversation_id: fil, auteur_id: prestataire.id,
      contenu: `Message fictif ${i} — ${'Un texte suffisamment long pour vérifier la lecture réelle et conserver une position dans le fil. '.repeat(4)}`, created_at: date }));
    const { data: recus, error: em } = await s.from('messages').insert(lignes).select('id');
    if (em) throw em;
    return { s, client, prestataire, fil, recus: recus!, nettoyer: async () => { for (const id of ids) await s.auth.admin.deleteUser(id); } };
  } catch (e) { for (const id of ids) await s.auth.admin.deleteUser(id); throw e; }
}

test('fil : pagination à dates égales et brouillon conservé pendant un détour', async ({ page }) => {
  const d = await preparer(70);
  try {
    await seConnecter(page, d.client, `/messages/${d.fil}`);
    await expect(page.locator('[data-message-id]')).toHaveCount(50);
    await expect(page.getByText('Des messages non lus sont plus anciens.')).toBeVisible();
    const premier = [...d.recus].sort((a,b) => a.id.localeCompare(b.id))[0];
    expect((await d.s.from('messages').select('lu_le').eq('id', premier.id).single()).data?.lu_le).toBeNull();
    await page.getByRole('button', { name: 'Messages précédents', exact: true }).click();
    await expect(page.locator('[data-message-id]')).toHaveCount(71);
    expect(new Set(await page.locator('[data-message-id]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.messageId))).size).toBe(71);
    const champ = page.getByRole('textbox', { name: 'Message', exact: true });
    await champ.fill('Brouillon privé du test de navigation');
    // Le menu mobile fermé contient aussi les liens dans le DOM : viser la navigation accessible.
    const listeMessages = page.getByRole('banner').getByRole('navigation', { name: 'Navigation', exact: true })
      .getByRole('link', { name: /^Messages non lus : \d+$/ });
    await expect(listeMessages).toHaveAttribute('href', '/messages');
    await listeMessages.click();
    await page.getByRole('link', { name: /Atelier Fil E2E/ }).click();
    await expect(champ).toHaveValue('Brouillon privé du test de navigation');
    await page.getByRole('button', { name: 'Mon compte', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Connexion', exact: true })).toBeVisible();
    await seConnecter(page, d.client, `/messages/${d.fil}`);
    await expect(champ).toHaveValue('');
  } finally { await d.nettoyer(); }
});

test('fil : arrivée hors écran sans saut, acquittement échoué puis lecture des seuls visibles', async ({ page }) => {
  const d = await preparer(12);
  const interdireLecture = async (route: import('@playwright/test').Route) => {
    if (route.request().method() === 'PATCH') await route.abort(); else await route.continue();
  };
  try {
    await page.route('**/rest/v1/messages?**', interdireLecture);
    await seConnecter(page, d.client, `/messages/${d.fil}`);
    await expect(page.getByText('Lecture non enregistrée. Réessayez.', { exact: true })).toBeVisible();
    const count = async () => (await d.s.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', d.fil).eq('auteur_id', d.prestataire.id).is('lu_le', null)).count;
    expect(await count()).toBe(12);
    const avant = page.locator('[data-message-id]').first();
    await expect(avant).toBeInViewport();
    const { data: nouveau, error } = await d.s.from('messages').insert({ conversation_id: d.fil, auteur_id: d.prestataire.id, contenu: 'Arrivée fictive pendant lecture de l’historique' }).select('id').single();
    if (error) throw error;
    await expect(page.locator(`[data-message-id="${nouveau!.id}"]`)).toHaveCount(1);
    await expect(avant).toBeInViewport();
    expect((await d.s.from('messages').select('lu_le').eq('id', nouveau!.id).single()).data?.lu_le).toBeNull();
    await page.unroute('**/rest/v1/messages?**', interdireLecture);
    await page.getByRole('button', { name: 'Réessayer', exact: true }).click();
    await expect.poll(count).toBeLessThan(13);
    expect((await d.s.from('messages').select('lu_le').eq('id', nouveau!.id).single()).data?.lu_le).toBeNull();
    // Le bouton progresse vers le premier non-lu suivant, sans sauter les intermédiaires.
    for (let tour = 0; tour < 12 && (await count())! > 0; tour++) {
      const avantLecture = (await count())!;
      const suite = page.getByRole('button', { name: /↓ .*nouveau.*message/i });
      await expect(suite).toBeVisible(); await suite.click();
      await expect.poll(count).toBeLessThan(avantLecture);
    }
    await expect.poll(count).toBe(0);
  } finally { await d.nettoyer(); }
});
