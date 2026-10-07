import { expect, test, type Page } from '@playwright/test';
import { lire, service, type Compte, codeSiDemande } from './outils';

// ANO-003 : le planning hebdomadaire d'un prestataire ne doit jamais se perdre,
// ni quand l'enregistrement est interrompu, ni après un chargement raté.

async function seConnecter(page: Page, compte: Compte, retour: string) {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(new RegExp(retour.replace(/[/?]/g, '\\$&')));
  await codeSiDemande(page, compte);
}

const plages = async (fiche: string) =>
  (await service().from('disponibilites_hebdo').select('jour_semaine').eq('prestataire_id', fiche)).data?.length ?? 0;

async function remettre(fiche: string) {
  const s = service();
  await s.from('disponibilites_hebdo').delete().eq('prestataire_id', fiche);
  await s.from('disponibilites_hebdo').insert([1, 2, 3, 4, 5, 6, 7].map((j) => ({ prestataire_id: fiche, jour_semaine: j, heure_debut: '08:00', heure_fin: '20:00' })));
}

test('WEB-021 planning : un enregistrement interrompu ne vide pas le planning', async ({ page }) => {
  const d = lire();
  try {
    expect(await plages(d.fiches.A)).toBe(7);
    await seConnecter(page, d.comptes.prestaA, '/espace/disponibilites');
    await expect(page.getByRole('button', { name: 'Enregistrer le planning' })).toBeVisible();
    // La connexion tombe au moment d'écrire les plages.
    await page.route('**/rest/v1/disponibilites_hebdo**', (route) => (route.request().method() === 'POST' ? route.abort('internetdisconnected') : route.continue()));
    await page.route('**/rest/v1/rpc/enregistrer_semaine**', (route) => route.abort('internetdisconnected'));
    await page.getByRole('button', { name: 'Enregistrer le planning' }).click();
    await expect(page.getByText(/non enregistré|Vérifiez votre connexion/).first()).toBeVisible();
    expect(await plages(d.fiches.A), 'plages encore en base').toBe(7);
  } finally {
    await remettre(d.fiches.A);
  }
});

test('WEB-022 planning : après un chargement raté, rien ne s’enregistre à la place du vrai planning', async ({ page }) => {
  const d = lire();
  try {
    await seConnecter(page, d.comptes.prestaA, '/compte');
    await page.route('**/rest/v1/disponibilites_hebdo?select=**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur simulée"}' }));
    await page.goto('/espace/disponibilites');
    await expect(page.getByRole('heading', { name: /Mes disponibilités|Impossible de charger/ }).first()).toBeVisible();
    await page.waitForTimeout(1000);
    const enregistrer = page.getByRole('button', { name: 'Enregistrer le planning' });
    if ((await enregistrer.count()) > 0 && (await enregistrer.isEnabled())) {
      await page.getByRole('checkbox').first().check();
      await enregistrer.click();
      await page.waitForTimeout(1500);
    }
    expect(await plages(d.fiches.A), 'plages encore en base').toBe(7);
    await expect(page.getByText(/impossible de charger|n’a pas pu être chargé|Réessayer/i).first()).toBeVisible();
  } finally {
    await remettre(d.fiches.A);
  }
});
