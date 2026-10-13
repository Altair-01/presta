import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';

/** PNG de 8 × 8, assez pour passer par createImageBitmap et le canevas. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
  'base64',
);

/**
 * Module de profil (13/10/2026), sur la base locale : identité enregistrée champ par champ,
 * photo déposée dans son dossier sous un nom aléatoire, numéro changé par code SMS (numéro de
 * test de `config.toml`, code fixe : rien ne part), demande sur ses données.
 */
test('profil : identité, photo, téléphone vérifié par code, mes données', async ({ page }) => {
  const t0 = Date.now();
  const email = `e2e-profil-${t0}@audit.test`;
  const motDePasse = `E2e-${crypto.randomUUID()}A1`;
  const s = service();
  const { data, error } = await s.auth.admin.createUser({
    email, password: motDePasse, email_confirm: true, user_metadata: { nom_complet: 'Awa Diop', role: 'client' },
  });
  if (error) throw error;
  const uid = data.user.id;
  try {
    await seConnecter(page, { email, motDePasse }, '/compte');
    await expect(page.getByRole('heading', { level: 1, name: 'Awa Diop' })).toBeVisible();
    await expect(page.getByText(/Profil complété à \d+ %/).first()).toBeVisible();

    // Identité : une erreur de saisie s'affiche sous le champ, rien ne part.
    await page.getByRole('link', { name: 'Modifier mon profil' }).click();
    await expect(page).toHaveURL(/\/compte\/profil$/);
    await page.getByLabel('Prénom').fill('');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Indiquez votre prénom' })).toBeVisible();
    await page.getByLabel('Prénom').fill('Aïssatou');
    await page.getByLabel('Nom d’affichage').fill('Awa');
    await page.getByLabel('Présentation').fill('Cliente à Dakar.');
    await page.getByLabel('Ville').fill('Dakar');

    // Photo : enregistrée tout de suite, dans son dossier, sous un nom aléatoire.
    await page.locator('input[type=file]').first().setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
    await expect
      .poll(async () => (await s.from('profils').select('avatar_url').eq('id', uid).single()).data?.avatar_url ?? '')
      .toMatch(new RegExp(`/profils/${uid}/[0-9a-f]{32}\\.jpg$`));

    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page).toHaveURL(/\/compte$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Awa' })).toBeVisible();
    const { data: profil } = await s.from('profils').select('prenom, nom, nom_complet, nom_affichage, bio, ville').eq('id', uid).single();
    expect(profil).toEqual({ prenom: 'Aïssatou', nom: 'Diop', nom_complet: 'Aïssatou Diop', nom_affichage: 'Awa', bio: 'Cliente à Dakar.', ville: 'Dakar' });

    // Téléphone : un mauvais code est refusé, le bon enregistre le numéro vérifié.
    await page.getByRole('link', { name: /Téléphone portable/ }).click();
    await page.getByLabel('Nouveau numéro').fill('77 000 00 01');
    await page.getByRole('button', { name: 'Recevoir le code' }).click();
    await expect(page.getByText('Code envoyé au +221770000001.')).toBeVisible();
    await page.getByLabel('Code reçu par SMS').fill('000000');
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel('Code reçu par SMS').fill('123456');
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page).toHaveURL(/\/compte$/);
    const { data: contact } = await s.from('profils_contact').select('telephone, telephone_verifie_le').eq('profil_id', uid).single();
    expect(contact?.telephone).toBe('+221770000001');
    expect(contact?.telephone_verifie_le).toBeTruthy();
    const { count } = await s.from('notifications').select('id', { count: 'exact', head: true }).eq('destinataire_id', uid).eq('type', 'securite');
    expect(count).toBe(1);

    // Mes données : une demande, puis le bouton passe « en cours ».
    await page.goto('/compte/donnees');
    await page.getByRole('button', { name: 'Demander' }).first().click();
    await expect(page.getByRole('button', { name: 'Demande en cours' })).toBeVisible();
  } finally {
    await s.from('demandes_donnees').delete().eq('profil_id', uid);
    const { data: fichiers } = await s.storage.from('profils').list(uid);
    if (fichiers?.length) await s.storage.from('profils').remove(fichiers.map((f) => `${uid}/${f.name}`));
    await s.auth.admin.deleteUser(uid);
  }
});
