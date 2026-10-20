import { deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { service } from './local';
import { seConnecter } from './aides';

/** PNG uni de `l` × `h` pixels. */
function png(l: number, h: number): Buffer {
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const o of b) {
      c ^= o;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return ~c >>> 0;
  };
  const bloc = (type: string, d: Buffer) => {
    const t = Buffer.concat([Buffer.from(type), d]);
    const n = Buffer.alloc(4);
    n.writeUInt32BE(d.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(t));
    return Buffer.concat([n, t, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const lignes = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(l * 3, 0x9a)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloc('IHDR', ihdr), bloc('IDAT', deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))]);
}

/** Largeur et hauteur d'un JPEG (premier segment SOF). */
async function dimensionsJpeg(url: string): Promise<[number, number]> {
  const b = Buffer.from(await (await fetch(url)).arrayBuffer());
  let i = 2;
  while (i < b.length) {
    const marqueur = b[i + 1];
    if (marqueur >= 0xc0 && marqueur <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('JPEG sans dimensions');
}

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
    // Compte sans numéro (créé avant qu'on le demande) : le numéro est exigé avant tout.
    await seConnecter(page, { email, motDePasse }, '/compte');
    await expect(page).toHaveURL(/\/compte\/telephone\?retour=%2Fcompte$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Votre numéro de portable' })).toBeVisible();
    await page.goto('/reservations');
    await expect(page).toHaveURL(/\/compte\/telephone/);
    await page.getByLabel('Numéro de portable').fill('12');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Numéro de portable invalide' })).toBeVisible();
    await page.getByLabel('Numéro de portable').fill('77 000 00 09');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page).toHaveURL(/\/reservations$/);
    await page.goto('/compte');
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

    // Photo : recadrée (carré, centré par défaut), enregistrée dans son dossier sous un nom aléatoire.
    await page.locator('input[type=file]').first().setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: png(300, 150) });
    await expect(page.getByRole('dialog', { name: 'Cadrer la photo de profil' })).toBeVisible();
    await page.getByRole('button', { name: 'Valider le cadrage' }).click();
    await expect
      .poll(async () => (await s.from('profils').select('avatar_url').eq('id', uid).single()).data?.avatar_url ?? '')
      .toMatch(new RegExp(`/profils/${uid}/[0-9a-f]{32}\\.jpg$`));
    const avatar = (await s.from('profils').select('avatar_url').eq('id', uid).single()).data!.avatar_url!;
    expect(await dimensionsJpeg(avatar)).toEqual([150, 150]);

    // Bannière : recadrée en 3:1.
    await page.locator('input[type=file]').nth(1).setInputFiles({ name: 'banniere.png', mimeType: 'image/png', buffer: png(300, 300) });
    await page.getByRole('dialog', { name: 'Cadrer la bannière' }).getByRole('button', { name: 'Valider le cadrage' }).click();
    await expect.poll(async () => (await s.from('profils').select('banniere_url').eq('id', uid).single()).data?.banniere_url ?? '').toContain(`/profils/${uid}/`);
    const banniere = (await s.from('profils').select('banniere_url').eq('id', uid).single()).data!.banniere_url!;
    expect(await dimensionsJpeg(banniere)).toEqual([300, 100]);

    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page).toHaveURL(/\/compte$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Awa' })).toBeVisible();
    const { data: profil } = await s.from('profils').select('prenom, nom, nom_complet, nom_affichage, bio, ville').eq('id', uid).single();
    expect(profil).toEqual({ prenom: 'Aïssatou', nom: 'Diop', nom_complet: 'Aïssatou Diop', nom_affichage: 'Awa', bio: 'Cliente à Dakar.', ville: 'Dakar' });

    // Téléphone : déclaré sans code tant qu'aucun fournisseur SMS n'est actif, vérifié par code ensuite.
    await expect(page.getByRole('link', { name: /Téléphone portable \+221770000009/ })).toBeVisible();
    await s.from('parametres').update({ valeur: 1 }).eq('cle', 'compte.sms_actif');
    await page.reload();
    // Un mauvais code est refusé, le bon enregistre le numéro vérifié.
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
    // Deux avertissements : le numéro déclaré à l'arrivée, puis le numéro vérifié par code.
    expect(count).toBe(2);

    // Connexion par le numéro, à la place de l'adresse.
    await page.context().clearCookies();
    await page.goto('/connexion');
    await page.getByPlaceholder('vous@exemple.sn').fill('77 000 00 01');
    await page.getByPlaceholder('Votre mot de passe').fill('Faux-1234');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Numéro ou mot de passe incorrect.' })).toBeVisible();
    await seConnecter(page, { email: '77 000 00 01', motDePasse }, '/compte');

    // Mes données : une demande, puis le bouton passe « en cours ».
    await page.goto('/compte/donnees');
    await page.getByRole('button', { name: 'Demander' }).first().click();
    await expect(page.getByRole('button', { name: 'Demande en cours' })).toBeVisible();
  } finally {
    await s.from('parametres').update({ valeur: 0 }).eq('cle', 'compte.sms_actif');
    await s.from('demandes_donnees').delete().eq('profil_id', uid);
    const { data: fichiers } = await s.storage.from('profils').list(uid);
    if (fichiers?.length) await s.storage.from('profils').remove(fichiers.map((f) => `${uid}/${f.name}`));
    await s.auth.admin.deleteUser(uid);
  }
});
