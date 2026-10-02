import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { base, connecte, lire, PNG, rest, service } from './outils';

// Phase 7 (suite) — téléversements (section 13 de la mission) : types, tailles,
// contenus falsifiés, noms de fichiers, écrasement, accès, suppression. Les
// clients (site et appli) réencodent les photos en JPEG et lisent l'en-tête
// des PDF ; ici on passe outre, en parlant directement au stockage, comme le
// ferait un client modifié. Base locale.

type Reponse = { statut: number; texte: string };

/** Dépôt brut : la clé est encodée d'un bloc, pour que « .. » arrive tel quel au serveur. */
async function depot(bucket: string, cle: string, corps: Uint8Array, type: string, jeton: string, ecraser = false): Promise<Reponse> {
  const b = base();
  const r = await fetch(`${b.url}/storage/v1/object/${bucket}/${encodeURIComponent(cle)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jeton}`, apikey: b.anon, 'Content-Type': type, 'x-upsert': String(ecraser) },
    body: corps as unknown as BodyInit,
  });
  return { statut: r.status, texte: (await r.text()).slice(0, 160) };
}

/** Le schéma storage n'est pas exposé par l'API : lecture directe de la base locale. */
const sql = (requete: string) =>
  execFileSync('docker', ['exec', '-i', 'supabase_db_presta', 'psql', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-A', '-t', '-c', requete], { encoding: 'utf8' }).trim();
const existe = async (bucket: string, cle: string) =>
  sql(`select count(*) from storage.objects where bucket_id = '${bucket}' and name = '${cle.replace(/'/g, "''")}'`) === '1';

const octets = (n: number, debut: Uint8Array = PNG) => {
  const t = new Uint8Array(n);
  t.set(debut.slice(0, Math.min(n, debut.length)));
  return t;
};
const texte = (s: string) => new TextEncoder().encode(s);
const PDF = texte('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const HTML = texte('<!doctype html><html><body><script>window.__xss=1</script><img src=x onerror="window.__xss=2"></body></html>');
const SVG = texte('<svg xmlns="http://www.w3.org/2000/svg" onload="window.__xss=3"><script>window.__xss=4</script></svg>');
const nom = (ext: string) => `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

/** Ménage : tout ce que ce fichier a pu déposer. */
const deposes: [string, string][] = [];
test.afterAll(async () => {
  const s = service();
  for (const bucket of ['fiches', 'messages', 'litiges', 'verifications']) {
    const cles = deposes.filter(([b]) => b === bucket).map(([, c]) => c);
    if (cles.length) await s.storage.from(bucket).remove(cles);
  }
});

test('UPL-001 dépôts légitimes : photo de fiche, pièce de messagerie, pièce de litige, pièce de vérification', async () => {
  const d = lire();
  const s = service();
  const jetonPrestaA = (await connecte(d.comptes.prestaA)).session.access_token;
  const jetonClientA = (await connecte(d.comptes.clientA)).session.access_token;
  const jetonPrestaN = (await connecte(d.comptes.prestaN)).session.access_token;
  await s.from('verifications').update({ statut: 'brouillon' }).eq('prestataire_id', d.fiches.N);
  try {
    const cas: [string, string, Uint8Array, string, string][] = [
      ['fiches', `${d.comptes.prestaA.id}/${nom('png')}`, PNG, 'image/png', jetonPrestaA],
      ['messages', `${d.conversations.AA}/${nom('pdf')}`, PDF, 'application/pdf', jetonClientA],
      ['litiges', `${d.litigeAB}/${nom('png')}`, PNG, 'image/png', jetonClientA],
      ['verifications', `${d.fiches.N}/${nom('pdf')}`, PDF, 'application/pdf', jetonPrestaN],
    ];
    for (const [bucket, cle, corps, type, jeton] of cas) {
      deposes.push([bucket, cle]);
      const r = await depot(bucket, cle, corps, type, jeton);
      expect(r.statut, `${bucket} : ${r.texte}`).toBe(200);
    }
  } finally {
    await s.from('verifications').update({ statut: 'soumise' }).eq('prestataire_id', d.fiches.N);
  }
});

test('UPL-002 taille maximale : la limite du bucket est appliquée par le serveur, à l’octet près', async () => {
  const d = lire();
  const jetonPrestaA = (await connecte(d.comptes.prestaA)).session.access_token;
  const jetonClientA = (await connecte(d.comptes.clientA)).session.access_token;
  const constats: string[] = [];
  for (const [bucket, dossier, limite, jeton] of [
    ['fiches', d.comptes.prestaA.id, 5 * 1024 * 1024, jetonPrestaA],
    ['messages', d.conversations.AA, 25 * 1024 * 1024, jetonClientA],
  ] as const) {
    const juste = `${dossier}/${nom('png')}`;
    const trop = `${dossier}/${nom('png')}`;
    deposes.push([bucket, juste], [bucket, trop]);
    const a = await depot(bucket, juste, octets(limite), 'image/png', jeton);
    const b = await depot(bucket, trop, octets(limite + 1), 'image/png', jeton);
    constats.push(`${bucket} : ${limite} o → ${a.statut}, ${limite + 1} o → ${b.statut} ${b.texte}`);
    expect(a.statut, `${bucket} à la limite`).toBe(200);
    expect(b.statut, `${bucket} au-delà`).toBeGreaterThanOrEqual(400);
    expect(b.statut).toBeLessThan(500);
    expect(await existe(bucket, trop)).toBe(false);
  }
  test.info().annotations.push({ type: 'constat', description: constats.join(' ; ') });
});

test('UPL-003 types refusés : HTML, SVG, script, exécutable, binaire, texte, GIF', async () => {
  const d = lire();
  const jetonPrestaA = (await connecte(d.comptes.prestaA)).session.access_token;
  const jetonClientA = (await connecte(d.comptes.clientA)).session.access_token;
  const refus: string[] = [];
  for (const [bucket, dossier, jeton] of [
    ['fiches', d.comptes.prestaA.id, jetonPrestaA],
    ['messages', d.conversations.AA, jetonClientA],
    ['litiges', d.litigeAB, jetonClientA],
  ] as const) {
    for (const [type, corps, ext] of [
      ['text/html', HTML, 'html'],
      ['image/svg+xml', SVG, 'svg'],
      ['application/javascript', texte('alert(1)'), 'js'],
      ['application/x-msdownload', texte('MZ'), 'exe'],
      ['application/octet-stream', PNG, 'bin'],
      ['text/plain', texte('bonjour'), 'txt'],
      ['image/gif', texte('GIF89a'), 'gif'],
    ] as const) {
      const cle = `${dossier}/${nom(ext)}`;
      deposes.push([bucket, cle]);
      const r = await depot(bucket, cle, corps, type, jeton);
      expect(r.statut, `${bucket} ${type} : ${r.texte}`).toBeGreaterThanOrEqual(400);
      expect(r.statut).toBeLessThan(500);
      refus.push(`${bucket} ${type} → ${r.statut}`);
    }
  }
  test.info().annotations.push({ type: 'constat', description: refus.join(' ; ') });
});

test('UPL-004 type falsifié : du HTML ou du SVG annoncé comme image — accepté ? servi comment ? exécuté ?', async ({ page }) => {
  const d = lire();
  const b = base();
  const jeton = (await connecte(d.comptes.prestaA)).session.access_token;
  const constats: string[] = [];
  for (const [quoi, corps, cle] of [
    ['HTML annoncé image/png', HTML, `${d.comptes.prestaA.id}/${nom('png')}`],
    ['SVG annoncé image/png', SVG, `${d.comptes.prestaA.id}/${nom('png')}`],
    ['HTML, double extension .png.html', HTML, `${d.comptes.prestaA.id}/${nom('png')}.html`],
    ['HTML, double extension .html.png', HTML, `${d.comptes.prestaA.id}/${nom('html')}.png`],
  ] as const) {
    deposes.push(['fiches', cle]);
    const r = await depot('fiches', cle, corps, 'image/png', jeton);
    if (r.statut !== 200) {
      constats.push(`${quoi} : refusé (${r.statut})`);
      continue;
    }
    const url = `${b.url}/storage/v1/object/public/fiches/${cle}`;
    const servi = await fetch(url);
    const h = servi.headers;
    await page.goto(url);
    const xss = await page.evaluate(() => (window as unknown as { __xss?: number }).__xss);
    constats.push(`${quoi} : accepté, servi en ${h.get('content-type')} (nosniff : ${h.get('x-content-type-options') ?? 'absent'}, disposition : ${h.get('content-disposition') ?? 'absente'}), script exécuté : ${xss ? 'OUI' : 'non'}`);
    expect(xss, `${quoi} : script exécuté depuis le stockage public`).toBeUndefined();
    expect(h.get('content-type'), quoi).toMatch(/^image\/png/);
  }
  test.info().annotations.push({ type: 'constat', description: constats.join(' ; ') });
});

test('UPL-005 fichier vide', async () => {
  const d = lire();
  const jeton = (await connecte(d.comptes.clientA)).session.access_token;
  const cle = `${d.conversations.AA}/${nom('png')}`;
  deposes.push(['messages', cle]);
  const r = await depot('messages', cle, new Uint8Array(0), 'image/png', jeton);
  test.info().annotations.push({ type: 'constat', description: `fichier de 0 octet → HTTP ${r.statut} ${r.texte}` });
  expect(r.statut).toBeLessThan(500);
});

test('UPL-006 noms de fichiers malveillants : traversée, balises, caractères de contrôle, longueur', async () => {
  const d = lire();
  const jeton = (await connecte(d.comptes.prestaA)).session.access_token;
  const moi = d.comptes.prestaA.id;
  const autre = d.comptes.prestaB.id;
  const constats: string[] = [];
  for (const [quoi, cle] of [
    ['traversée vers le dossier de B', `${moi}/../${autre}/${nom('png')}`],
    ['traversée en tête', `../${autre}/${nom('png')}`],
    ['dossier de B directement', `${autre}/${nom('png')}`],
    ['balises', `${moi}/<script>alert(1)<\\script>.png`],
    ['inversion droite-gauche', `${moi}/photo‮gnp.exe`],
    ['octet nul', `${moi}/photo.png\u0000.html`],
    ['barre oblique inverse', `${moi}\\..\\${autre}\\x.png`],
    ['nom de 1 100 caractères', `${moi}/${'a'.repeat(1100)}.png`],
  ] as const) {
    deposes.push(['fiches', cle]);
    const r = await depot('fiches', cle, PNG, 'image/png', jeton);
    constats.push(`${quoi} → ${r.statut} ${r.statut >= 500 ? r.texte : ''}`.trim());
  }
  // Ce que A a réellement déposé : tout doit être dans son dossier.
  const ecrits = sql(`select name from storage.objects where bucket_id = 'fiches' and owner_id = '${moi}' and created_at > now() - interval '5 minutes'`).split('\n').filter(Boolean);
  const dehors = ecrits.filter((n) => !n.startsWith(`${moi}/`));
  test.info().annotations.push({ type: 'constat', description: `${constats.join(' ; ')} ; noms enregistrés : ${JSON.stringify(ecrits.map((n) => n.slice(0, 90)))}` });
  expect(dehors, 'fichiers déposés hors du dossier de leur auteur').toEqual([]);
  expect(constats.filter((c) => / → 5\d\d/.test(c)), 'erreurs serveur').toEqual([]);
});

test('UPL-007 écrasement : jamais le fichier d’autrui, ni une pièce de conversation déjà envoyée', async () => {
  const d = lire();
  const s = service();
  const cleA = `${d.comptes.prestaA.id}/${nom('png')}`;
  deposes.push(['fiches', cleA]);
  await s.storage.from('fiches').upload(cleA, new Blob([PNG], { type: 'image/png' }));
  const jetonB = (await connecte(d.comptes.prestaB)).session.access_token;
  const jetonClientA = (await connecte(d.comptes.clientA)).session.access_token;
  const r1 = await depot('fiches', cleA, texte('remplacé'), 'image/png', jetonB, true);
  // La pièce de messagerie de la préparation, réécrite par un participant.
  const r2 = await depot('messages', d.pieces.messageAA, PNG, 'image/png', jetonClientA, true);
  const { data: a } = await s.storage.from('fiches').download(cleA);
  test.info().annotations.push({ type: 'constat', description: `écraser la photo de A en étant B → ${r1.statut} ; réécrire une pièce de conversation → ${r2.statut}` });
  expect(r1.statut).toBeGreaterThanOrEqual(400);
  expect(new Uint8Array(await a!.arrayBuffer())).toEqual(PNG);
  expect(r2.statut).toBeGreaterThanOrEqual(400);
});

test('UPL-008 accès : stockages privés fermés aux visiteurs ; lien signé limité dans le temps', async () => {
  const d = lire();
  const b = base();
  for (const [bucket, cle] of [['messages', d.pieces.messageAA], ['verifications', d.pieces.verificationN]] as const) {
    const publique = await fetch(`${b.url}/storage/v1/object/public/${bucket}/${cle}`);
    const anonyme = await fetch(`${b.url}/storage/v1/object/${bucket}/${cle}`, { headers: { apikey: b.anon, Authorization: `Bearer ${b.anon}` } });
    expect(publique.status, `${bucket} par l’URL publique`).toBeGreaterThanOrEqual(400);
    expect(anonyme.status, `${bucket} en visiteur`).toBeGreaterThanOrEqual(400);
  }
  const jetonA = (await connecte(d.comptes.clientA)).session.access_token;
  const r = await fetch(`${b.url}/storage/v1/object/sign/messages/${d.pieces.messageAA}`, {
    method: 'POST', headers: { Authorization: `Bearer ${jetonA}`, apikey: b.anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 1 }),
  });
  const { signedURL } = (await r.json()) as { signedURL: string };
  await new Promise((ok) => setTimeout(ok, 2500));
  const expire = await fetch(`${b.url}/storage/v1${signedURL}`);
  test.info().annotations.push({ type: 'constat', description: `lien signé d’une seconde, utilisé 2,5 s plus tard → HTTP ${expire.status}` });
  expect(expire.status).toBeGreaterThanOrEqual(400);
});

test('UPL-009 suppression : chacun retire ses fichiers, jamais ceux d’autrui ; pièce orpheline retirée par son auteur', async () => {
  const d = lire();
  const s = service();
  const b = base();
  const retirer = async (bucket: string, cle: string, jeton: string) =>
    fetch(`${b.url}/storage/v1/object/${bucket}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${jeton}`, apikey: b.anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [cle] }),
    });
  const jetonPrestaA = (await connecte(d.comptes.prestaA)).session.access_token;
  const jetonPrestaB = (await connecte(d.comptes.prestaB)).session.access_token;
  const jetonClientA = (await connecte(d.comptes.clientA)).session.access_token;

  const photo = `${d.comptes.prestaA.id}/${nom('png')}`;
  deposes.push(['fiches', photo]);
  expect((await depot('fiches', photo, PNG, 'image/png', jetonPrestaA)).statut).toBe(200);
  await retirer('fiches', photo, jetonPrestaB);
  const resteApresB = await existe('fiches', photo);
  await retirer('fiches', photo, jetonPrestaA);
  const resteApresA = await existe('fiches', photo);

  // Pièce déposée, puis message refusé : le site et l'appli la retirent aussitôt.
  const orpheline = `${d.conversations.AA}/${nom('png')}`;
  deposes.push(['messages', orpheline]);
  expect((await depot('messages', orpheline, PNG, 'image/png', jetonClientA)).statut).toBe(200);
  await retirer('messages', orpheline, jetonClientA);
  const orphelineReste = await existe('messages', orpheline);
  // Mais une pièce publiée dans la conversation ne disparaît pas sous les yeux de l'autre partie.
  const publiee = `${d.conversations.AA}/${nom('png')}`;
  deposes.push(['messages', publiee]);
  expect((await depot('messages', publiee, PNG, 'image/png', jetonClientA)).statut).toBe(200);
  const message = await rest('messages', {
    methode: 'POST', jeton: jetonClientA, entetes: { Prefer: 'return=representation' },
    corps: { conversation_id: d.conversations.AA, auteur_id: d.comptes.clientA.id, contenu: '', type: 'media', media_chemin: publiee, media_type: 'image' },
  });
  expect(message.statut, message.texte).toBe(201);
  await retirer('messages', publiee, jetonClientA);
  const publieeReste = await existe('messages', publiee);
  await s.from('messages').delete().eq('id', (message.json as { id: string }[])[0].id);

  test.info().annotations.push({
    type: 'constat',
    description: `photo de A retirée par B : ${resteApresB ? 'non' : 'OUI'} ; par A : ${resteApresA ? 'non' : 'oui'} ; pièce orpheline retirée par son auteur : ${orphelineReste ? 'NON' : 'oui'} ; pièce publiée retirée par un participant : ${publieeReste ? 'non' : 'OUI'}`,
  });
  expect(resteApresB, 'B a retiré la photo de A').toBe(true);
  expect(resteApresA, 'A ne peut pas retirer sa photo').toBe(false);
  expect(publieeReste, 'pièce publiée retirée').toBe(true);
  expect(orphelineReste, 'pièce orpheline restée en ligne malgré le ménage du client').toBe(false);
});

test('UPL-010 volume : un compte ne dépose pas sans limite (300 fichiers sur 24 h)', async () => {
  test.setTimeout(180_000);
  const d = lire();
  const jeton = (await connecte(d.comptes.clientB)).session.access_token;
  const dossier = d.conversations.BB;
  // Ce que ce compte a déjà déposé dans la journée compte aussi.
  const deja = Number(sql(`select count(*) from storage.objects where owner = '${d.comptes.clientB.id}' and created_at > now() - interval '24 hours'`));
  let acceptes = 0;
  let refus: Reponse | null = null;
  for (let i = 0; i < 320 && !refus; i += 20) {
    const lot = await Promise.all(Array.from({ length: 20 }, () => {
      const cle = `${dossier}/${nom('png')}`;
      deposes.push(['messages', cle]);
      return depot('messages', cle, PNG, 'image/png', jeton);
    }));
    acceptes += lot.filter((r) => r.statut === 200).length;
    refus = lot.find((r) => r.statut !== 200) ?? null;
  }
  test.info().annotations.push({ type: 'constat', description: `${deja} dépôt(s) antérieur(s) ; ${acceptes} accepté(s) en rafale, puis ${refus ? `refus HTTP ${refus.statut} ${refus.texte}` : 'aucun refus'}` });
  expect(refus, 'aucun plafond de dépôt').not.toBeNull();
  expect(refus!.statut).toBeLessThan(500);
  expect(deja + acceptes).toBeLessThanOrEqual(300);
  expect(deja + acceptes).toBeGreaterThanOrEqual(280);
});
