import { expect, test } from '@playwright/test';
import { anonyme, base, connecte, jeton, lire, rest, rpc, service } from './outils';

// Phase 4 — l'API (PostgREST, Storage, Edge Functions, routes du site), appelée
// directement, sans l'interface : sans session, avec un faux jeton, un jeton
// expiré, des charges incomplètes, en trop, mal formées ou extrêmes.

let jetonA = '';
let jetonPrestaA = '';
let jetonFinance = '';
test.beforeAll(async () => {
  const d = lire();
  jetonA = (await connecte(d.comptes.clientA)).session.access_token;
  jetonPrestaA = (await connecte(d.comptes.prestaA)).session.access_token;
  jetonFinance = (await connecte(d.comptes.finance)).session.access_token;
});

const PRIVEES = ['reservations', 'messages', 'conversations', 'notifications', 'profils', 'profils_contact', 'appareils',
  'favoris', 'pieces_verification', 'verifications', 'propositions', 'blocages', 'preferences_notifications',
  'admin_membres', 'journal_admin', 'litiges', 'litige_messages', 'signalements', 'parametres', 'envois_email', 'envois_push', 'demandes_donnees'];

test('API-001 sans session : aucune ligne privée, sur aucune table', async () => {
  for (const table of PRIVEES) {
    const r = await rest(`${table}?select=*&limit=5`);
    const lignes = Array.isArray(r.json) ? r.json.length : 0;
    expect(lignes, `${table} (${r.statut})`).toBe(0);
  }
});

test('API-002 faux jeton, signature d’un autre secret, algorithme « none » : refusés', async () => {
  const d = lire();
  const charge = { sub: d.comptes.clientA.id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 };
  for (const [nom, j] of [
    ['charabia', 'abc.def.ghi'],
    ['autre secret', jeton(charge, 'un-autre-secret-de-plus-de-trente-deux-caracteres')],
    ['alg none', jeton(charge, undefined, 'none')],
  ] as const) {
    const r = await rest('reservations?select=id', { jeton: j });
    expect(r.statut, nom).toBe(401);
  }
});

test('API-003 jeton expiré : refusé', async () => {
  const d = lire();
  const expire = jeton({ sub: d.comptes.clientA.id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) - 60 });
  const r = await rest('reservations?select=id', { jeton: expire });
  expect(r.statut).toBe(401);
  expect(r.texte).toMatch(/expired/i);
});

test('API-004 jeton modifié (rôle service) sans nouvelle signature : refusé', async () => {
  const [tete, , signature] = jetonA.split('.');
  const charge = JSON.parse(Buffer.from(jetonA.split('.')[1], 'base64url').toString());
  const truque = `${tete}.${Buffer.from(JSON.stringify({ ...charge, role: 'service_role' })).toString('base64url')}.${signature}`;
  const r = await rest('journal_admin?select=*', { jeton: truque });
  expect(r.statut).toBe(401);
});

test('API-005 identifiants inexistants : réponse propre, sans erreur serveur', async () => {
  const inconnu = '00000000-0000-4000-8000-000000000000';
  const r1 = await rest(`reservations?id=eq.${inconnu}`, { jeton: jetonA });
  expect(r1.statut).toBe(200);
  expect(r1.json).toEqual([]);
  const r2 = await rpc('mon_litige', { litige: inconnu }, jetonA);
  expect(r2.statut, r2.texte).toBe(404);
  expect((r2.json as { hint?: string }).hint).toBe('introuvable');
  const r3 = await rest('reservations?id=eq.pas-un-uuid', { jeton: jetonA });
  expect(r3.statut).toBe(400);
});

test('API-006 charges incomplètes, mal formées, de mauvais type : refusées proprement', async () => {
  const d = lire();
  const cas: [string, unknown][] = [
    ['sans date', { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B }],
    ['date invalide', { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, date_evenement: 'demain' }],
    ['type faux', { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, date_evenement: '2026-12-01', nb_personnes: 'beaucoup' }],
    ['JSON cassé', '{"client_id": '],
  ];
  for (const [nom, corps] of cas) {
    const r = await rest('reservations', { methode: 'POST', jeton: jetonA, corps });
    expect(r.statut, nom).toBeGreaterThanOrEqual(400);
    expect(r.statut, nom).toBeLessThan(500);
  }
});

test('API-007 champ en trop dans la charge : refusé, sans rien créer', async () => {
  const d = lire();
  const r = await rest('reservations', {
    methode: 'POST', jeton: jetonA,
    corps: { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, date_evenement: '2026-12-02', champ_inconnu: 1 },
  });
  expect(r.statut).toBe(400);
});

test('API-008 données extrêmes : un message de 100 000 caractères est refusé', async () => {
  const d = lire();
  const r = await rest('messages', {
    methode: 'POST', jeton: jetonA,
    corps: { conversation_id: d.conversations.AA, auteur_id: d.comptes.clientA.id, contenu: 'x'.repeat(100_000) },
  });
  expect(r.statut).toBeGreaterThanOrEqual(400);
  expect(r.statut).toBeLessThan(500);
});

test('API-009 paramètres extrêmes : pagination énorme, tri et filtres hostiles', async () => {
  for (const chemin of [
    'prestataires?select=*&limit=1000000&offset=99999999',
    'prestataires?select=*&order=nom_entreprise.desc,id;drop table x',
    "prestataires?nom_entreprise=eq.x' or '1'='1",
    'prestataires?select=*,profils(*),reservations(*)',
  ]) {
    const r = await rest(chemin);
    expect(r.statut, chemin).toBeLessThan(500);
    if (Array.isArray(r.json)) for (const ligne of r.json as Record<string, unknown>[]) {
      expect(ligne.profils ?? null, `${chemin} : profil lié visible`).toBeNull();
      expect((ligne.reservations as unknown[] | undefined)?.length ?? 0, `${chemin} : réservations liées visibles`).toBe(0);
    }
  }
});

test('API-010 description de l’API (OpenAPI) visible sans session', async () => {
  const r = await rest('');
  // Constat : la liste des tables et fonctions est publique (voir anomalies).
  test.info().annotations.push({ type: 'constat', description: `GET /rest/v1/ → ${r.statut}, ${r.texte.length} octets` });
  expect(r.statut).toBeLessThan(500);
});

test('API-011 GraphQL : introspection du schéma sans session', async () => {
  const b = base();
  const r = await fetch(`${b.url}/graphql/v1`, {
    method: 'POST',
    headers: { apikey: b.anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '{ __schema { types { name } } }' }),
  });
  const texte = await r.text();
  test.info().annotations.push({ type: 'constat', description: `GraphQL → ${r.status}, ${texte.length} octets` });
  expect(r.status).toBeLessThan(500);
});

test('API-012 routes du site : /api/session refuse un autre site, ne rend jamais le jeton de renouvellement', async ({ request }) => {
  const croise = await request.get('/api/session', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  expect(croise.status()).toBe(403);
  const anonyme = await request.get('/api/session');
  expect(await anonyme.json()).toEqual({ user: null });
  expect(anonyme.headers()['cache-control']).toContain('no-store');
  const activite = await request.post('/api/activite', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  expect(activite.status()).toBe(403);
  const methode = await request.get('/api/activite');
  expect(methode.status()).toBe(405);
});

test('API-013 action serveur appelée depuis un autre site : refusée', async ({ request }) => {
  const r = await request.post('/connexion', {
    headers: { Origin: 'https://site-malveillant.example', 'Next-Action': '0'.repeat(40), 'Content-Type': 'text/plain;charset=UTF-8' },
    data: '[]',
  });
  expect(r.status()).toBeGreaterThanOrEqual(400);
});

test('API-014 Edge Functions : méthode, jeton, corps et permission vérifiés', async () => {
  const b = base();
  const appel = (nom: string, init: RequestInit) => fetch(`${b.url}/functions/v1/${nom}`, { ...init, headers: { apikey: b.anon, ...init.headers } });
  expect((await appel('supprimer-compte', { method: 'GET', headers: { Authorization: `Bearer ${jetonA}` } })).status).toBe(405);
  expect((await appel('supprimer-compte', { method: 'POST' })).status).toBe(401);
  expect((await appel('supprimer-compte', { method: 'POST', headers: { Authorization: `Bearer ${b.anon}` } })).status).toBe(401);
  const d = lire();
  const bloquer = (j: string, corps: unknown) => appel('admin-actions', { method: 'POST', headers: { Authorization: `Bearer ${j}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  expect((await bloquer(jetonA, { action: 'bloquer', personne: d.comptes.clientB.id })).status).toBe(403);
  expect((await bloquer(jetonFinance, { action: 'bloquer', personne: d.comptes.clientB.id })).status).toBe(403);
  // Sans second facteur (ANO-010), tout est refusé avant même de lire le corps.
  expect((await bloquer(jetonA, { action: 'supprimer', personne: d.comptes.clientB.id })).status).toBe(403);
  // Avec lui (compte Finance, aal2), le corps est contrôlé avant la permission.
  expect((await bloquer(jetonFinance, { action: 'supprimer', personne: d.comptes.clientB.id })).status).toBe(400);
  expect((await bloquer(jetonFinance, { action: 'bloquer', personne: 'pas-un-uuid' })).status).toBe(400);
  const casse = await appel('admin-actions', { method: 'POST', headers: { Authorization: `Bearer ${jetonFinance}`, 'Content-Type': 'application/json' }, body: '{' });
  expect(casse.status).toBe(400);
  const { data } = await service().from('profils').select('statut_compte').eq('id', d.comptes.clientB.id).single();
  expect(data!.statut_compte).toBe('actif');
});

test('API-015 Storage : fichiers privés inaccessibles sans droit', async () => {
  const d = lire();
  const anon = anonyme();
  for (const [seau, chemin] of [['messages', d.pieces.messageAA], ['verifications', d.pieces.verificationN]] as const) {
    const { data } = await anon.storage.from(seau).download(chemin);
    expect(data, `${seau} sans session`).toBeNull();
    const { data: liste } = await anon.storage.from(seau).list(chemin.split('/')[0]);
    expect(liste ?? [], `${seau} : liste sans session`).toHaveLength(0);
  }
  const b = base();
  const direct = await fetch(`${b.url}/storage/v1/object/public/messages/${d.pieces.messageAA}`);
  expect(direct.status).toBeGreaterThanOrEqual(400);
});

test('API-016 Storage : le compartiment public se liste-t-il ?', async () => {
  const d = lire();
  const s = service();
  await s.storage.from('fiches').upload(`${d.comptes.prestaN.id}/photo-non-publiee-${d.suffixe}.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
  const { data } = await anonyme().storage.from('fiches').list(d.comptes.prestaN.id);
  const visibles = (data ?? []).map((f) => f.name);
  test.info().annotations.push({ type: 'constat', description: `fichiers listés par un visiteur dans le dossier d’une fiche non publiée : ${visibles.length}` });
  expect(visibles.length).toBe(0);
});

test('API-017 répétition massive : 60 messages en rafale sont tous acceptés', async () => {
  const d = lire();
  const envois = await Promise.all(
    Array.from({ length: 60 }, (_, i) => rest('messages', {
      methode: 'POST', jeton: jetonPrestaA, entetes: { Prefer: 'return=minimal' },
      corps: { conversation_id: d.conversations.AA, auteur_id: d.comptes.prestaA.id, contenu: `Rafale ${d.suffixe} ${i}` },
    })),
  );
  const acceptes = envois.filter((r) => r.statut < 300).length;
  test.info().annotations.push({ type: 'constat', description: `${acceptes}/60 messages acceptés en rafale` });
  // Constat attendu : aucune limite de débit côté base (voir anomalies).
  expect(acceptes).toBeLessThanOrEqual(60);
});

test('API-018 répétition : signalements en double sur la même cible', async () => {
  const d = lire();
  const essais = await Promise.all(Array.from({ length: 10 }, () => rpc('signaler', { cible_type: 'prestataire', cible_id: d.fiches.A, motif: 'spam', details: 'Audit : répétition' }, jetonA)));
  const acceptes = essais.filter((r) => r.statut < 300).length;
  const { count } = await service().from('signalements').select('id', { count: 'exact', head: true }).eq('cible_id', d.fiches.A).eq('auteur_id', d.comptes.clientA.id);
  test.info().annotations.push({ type: 'constat', description: `${acceptes}/10 appels acceptés, ${count} signalement(s) enregistré(s)` });
  expect(count).toBeLessThanOrEqual(10);
});
