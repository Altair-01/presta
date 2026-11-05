import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';
import { numeroTest } from './numero-test';

async function jeu(avecFiche = true) {
  const s = service();
  const suffixe = crypto.randomUUID();
  const compte = { id: '', email: `preparation-${suffixe}@audit.test`, motDePasse: `Preparation-${suffixe}A1` };
  const { data, error } = await s.auth.admin.createUser({ email: compte.email, password: compte.motDePasse, email_confirm: true,
    user_metadata: { role: 'prestataire', nom_complet: 'Prestataire de préparation fictif', telephone: numeroTest() } });
  if (error) throw error;
  compte.id = data.user.id;
  try {
    let fiche: string | null = null;
    if (avecFiche) {
      const cat = await s.from('categories').select('id').eq('slug', 'plombier').single();
      if (cat.error) throw cat.error;
      const f = await s.from('prestataires').insert({ profil_id: compte.id, category_id: cat.data.id, nom_entreprise: 'Préparation fictive', region: 'dakar' }).select('id').single();
      if (f.error) throw f.error;
      fiche = f.data.id;
    }
    return { s, compte, fiche, nettoyer: () => s.auth.admin.deleteUser(compte.id) };
  } catch (e) { await s.auth.admin.deleteUser(compte.id); throw e; }
}

test('préparation : première étape réelle et abandon annulable de la fiche', async ({ page }) => {
  const d = await jeu(false);
  try {
    await seConnecter(page, d.compte, '/espace');
    await expect(page.getByText('0 sur 4 étapes terminées', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Continuer : Ma fiche →', exact: true }).click();
    await page.getByRole('heading', { name: 'Créer ma fiche', exact: true }).waitFor();
    const nom = page.getByLabel('Nom d’entreprise', { exact: true });
    await nom.fill('Nom fictif non enregistré');
    await expect(page.getByText('Modifications non enregistrées.', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: '← Préparation de votre activité', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Continuer la saisie', exact: true }).click();
    await expect(nom).toHaveValue('Nom fictif non enregistré');
    expect(new URL(page.url()).pathname).toBe('/espace/fiche');
    await page.getByRole('link', { name: '← Préparation de votre activité', exact: true }).click();
    await page.getByRole('button', { name: 'Quitter sans enregistrer', exact: true }).click();
    await expect(page).toHaveURL(/\/espace$/);
    expect((await d.s.from('prestataires').select('id').eq('profil_id', d.compte.id)).data).toHaveLength(0);
  } finally { await d.nettoyer(); }
});

test('planning : échec conserve la saisie et le serveur, succès enlève la protection', async ({ page }) => {
  const d = await jeu();
  const panne = async (r: import('@playwright/test').Route) => r.abort();
  try {
    await seConnecter(page, d.compte, '/espace/disponibilites');
    const lundi = page.getByRole('checkbox', { name: 'Lundi ouvert', exact: true });
    await expect(lundi).toBeEnabled(); await lundi.check();
    await page.route('**/rest/v1/rpc/enregistrer_semaine', panne);
    await page.getByRole('button', { name: 'Enregistrer le planning', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Planning non enregistré. Vérifiez votre connexion.');
    await expect(lundi).toBeChecked();
    expect((await d.s.from('disponibilites_hebdo').select('id').eq('prestataire_id', d.fiche!)).data).toHaveLength(0);
    await page.unroute('**/rest/v1/rpc/enregistrer_semaine', panne);
    await page.getByRole('button', { name: 'Enregistrer le planning', exact: true }).click();
    await expect(page.getByText('Planning enregistré.', { exact: true })).toBeVisible();
    await expect(page.getByText('Planning modifié, pas encore enregistré.', { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: '← Préparation de votre activité', exact: true }).click();
    await expect(page.getByText('Horaires publiés', { exact: true })).toBeVisible();
  } finally { await d.nettoyer(); }
});

test('prestation : Réessayer après des options refusées ne recrée ni prestation ni option réussie', async ({ page }) => {
  const d = await jeu();
  let creations = 0;
  const panne = async (r: import('@playwright/test').Route) => {
    if (r.request().method() === 'POST' && ++creations === 2) await r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Panne fictive E2E' }) });
    else await r.continue();
  };
  try {
    await seConnecter(page, d.compte, '/espace/prestations/nouvelle');
    await page.getByLabel('Titre', { exact: true }).fill('Intervention fictive');
    await page.getByRole('button', { name: 'Prix fixe', exact: true }).click();
    const retirer = page.getByRole('button', { name: /^Retirer l’option / });
    while (await retirer.count()) await retirer.first().click();
    await page.getByLabel('Prix (FCFA)', { exact: true }).fill('5000');
    for (const nom of ['Option fictive une', 'Option fictive deux']) {
      await page.getByRole('button', { name: '+ Ajouter une option', exact: true }).click();
      await page.getByPlaceholder('Nom de l’option', { exact: true }).last().fill(nom);
      await page.getByPlaceholder('Prix en FCFA', { exact: true }).last().fill('1000');
    }
    await page.route('**/rest/v1/prestation_options?**', panne);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Prestation enregistrée, mais certaines options non. Réessayez.');
    await page.unroute('**/rest/v1/prestation_options?**', panne);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page).toHaveURL(/\/espace\/prestations$/);
    const prestations = await d.s.from('prestations').select('id, prestation_options(id)').eq('prestataire_id', d.fiche!);
    expect(prestations.data).toHaveLength(1); expect(prestations.data![0].prestation_options).toHaveLength(2);
  } finally { await d.nettoyer(); }
});

test('renommer une fiche vérifiée rouvre son dossier et conserve le parcours de dépôt', async ({ page }) => {
  const d = await jeu();
  try {
    const badge = await d.s.from('prestataires').update({ verifie: true }).eq('id', d.fiche!);
    if (badge.error) throw badge.error;
    const dossier = await d.s.from('verifications').upsert({ prestataire_id: d.fiche!, statut: 'validee' });
    if (dossier.error) throw dossier.error;
    await seConnecter(page, d.compte, '/espace/fiche');
    await page.getByLabel('Nom d’entreprise', { exact: true }).fill('Préparation fictive renommée');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page).toHaveURL(/\/espace$/);
    await expect(page.getByText('À compléter', { exact: true })).toBeVisible();
    expect((await d.s.from('prestataires').select('verifie').eq('id', d.fiche!).single()).data?.verifie).toBe(false);
    expect((await d.s.from('verifications').select('statut').eq('prestataire_id', d.fiche!).single()).data?.statut).toBe('brouillon');
    await page.getByRole('link', { name: 'Vérification →', exact: true }).click();
    await expect(page.getByText('À compléter', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Envoyer à l’équipe', exact: true })).toBeVisible();
    await expect(page.getByText('Vérification à clarifier', { exact: true })).toHaveCount(0);
  } finally { await d.nettoyer(); }
});

test('D24-1 : un état désynchronisé badge absent et dossier validé ne promet ni visibilité ni renvoi', async ({ page }) => {
  const d = await jeu();
  try {
    // État contrôlé distinct du renommage normal, qui rouvre le dossier par déclencheur SQL.
    const dossier = await d.s.from('verifications').insert({ prestataire_id: d.fiche!, statut: 'validee' });
    if (dossier.error) throw dossier.error;
    await seConnecter(page, d.compte, '/espace');
    await expect(page.getByText('Vérification à clarifier', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continuer : Vérification →', exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'Vérification →', exact: true }).click();
    await expect(page.getByText('Vérification à clarifier', { exact: true })).toBeVisible();
    await expect(page.getByText('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Envoyer à l’équipe|Renvoyer le dossier)$/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Contacter l’équipe', exact: true })).toHaveAttribute('href', 'mailto:contact@prestakonnect.com');
  } finally { await d.nettoyer(); }
});
