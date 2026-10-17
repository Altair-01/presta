import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { anonyme, base, connecte, lire, PNG, rest, rpc, service, type CleCompte } from './outils';
import { numeroTest } from '../numero-test';

// Phase 6 — autorisations, par requêtes directes à l'API. Chaque tentative est
// vérifiée dans la base après coup (la vérité), pas seulement par le code HTTP.

const jetons = {} as Record<CleCompte, string>;
test.beforeAll(async () => {
  const d = lire();
  for (const cle of Object.keys(d.comptes) as CleCompte[]) {
    if (cle === 'bloque') continue;
    jetons[cle] = (await connecte(d.comptes[cle])).session.access_token;
  }
});

const s = () => service();
const ligne = async (table: string, id: string, colonnes = '*') => (await s().from(table).select(colonnes).eq('id', id).single()).data as unknown as Record<string, unknown>;
const patch = (table: string, filtre: string, corps: unknown, jeton: string) =>
  rest(`${table}?${filtre}`, { methode: 'PATCH', jeton, corps, entetes: { Prefer: 'return=representation' } });
const suppr = (table: string, filtre: string, jeton: string) => rest(`${table}?${filtre}`, { methode: 'DELETE', jeton, entetes: { Prefer: 'return=representation' } });
const ajout = (table: string, corps: unknown, jeton: string) => rest(table, { methode: 'POST', jeton, corps, entetes: { Prefer: 'return=representation' } });
const nbLignes = (r: { json: unknown }) => (Array.isArray(r.json) ? r.json.length : 0);

// ─── Accès horizontal : le client B face aux données du client A ─────────

test('AUTHZ-001 réservations d’autrui : ni lecture, ni modification, ni suppression', async () => {
  const d = lire();
  const avant = await ligne('reservations', d.reservations.AA);
  expect(nbLignes(await rest(`reservations?id=in.(${d.reservations.AA},${d.reservations.AB})`, { jeton: jetons.clientB }))).toBe(0);
  await patch('reservations', `id=eq.${d.reservations.AA}`, { statut: 'annulee', message: 'piraté' }, jetons.clientB);
  await suppr('reservations', `id=eq.${d.reservations.AA}`, jetons.clientB);
  const apres = await ligne('reservations', d.reservations.AA);
  expect(apres.statut).toBe(avant.statut);
  expect(apres.message).toBe(avant.message);
  // Le prestataire B non plus, sur une réservation chez A.
  expect(nbLignes(await rest(`reservations?id=eq.${d.reservations.AA}`, { jeton: jetons.prestaB }))).toBe(0);
});

test('AUTHZ-002 conversation d’autrui : ni lecture, ni écriture, ni usurpation d’auteur', async () => {
  const d = lire();
  expect(nbLignes(await rest(`messages?conversation_id=eq.${d.conversations.AA}`, { jeton: jetons.clientB }))).toBe(0);
  expect(nbLignes(await rest(`conversations?id=eq.${d.conversations.AA}`, { jeton: jetons.clientB }))).toBe(0);
  const marque = `Intrus ${Date.now()}`;
  await ajout('messages', { conversation_id: d.conversations.AA, auteur_id: d.comptes.clientB.id, contenu: marque }, jetons.clientB);
  await ajout('messages', { conversation_id: d.conversations.AA, auteur_id: d.comptes.clientA.id, contenu: marque }, jetons.clientB);
  await ajout('messages', { reservation_id: d.reservations.AA, auteur_id: d.comptes.clientB.id, contenu: marque }, jetons.clientB);
  const { count } = await s().from('messages').select('id', { count: 'exact', head: true }).eq('contenu', marque);
  expect(count).toBe(0);
});

test('AUTHZ-003 notifications, coordonnées, favoris, appareils, blocages d’autrui', async () => {
  const d = lire();
  const A = d.comptes.clientA.id;
  expect(nbLignes(await rest(`notifications?destinataire_id=eq.${A}`, { jeton: jetons.clientB }))).toBe(0);
  expect(nbLignes(await rest(`profils_contact?id=eq.${A}`, { jeton: jetons.clientB }))).toBe(0);
  expect(nbLignes(await rest(`favoris?profil_id=eq.${A}`, { jeton: jetons.clientB }))).toBe(0);
  expect(nbLignes(await rest(`appareils?profil_id=eq.${A}`, { jeton: jetons.clientB }))).toBe(0);
  expect(nbLignes(await rest(`blocages?bloqueur_id=eq.${A}`, { jeton: jetons.clientB }))).toBe(0);
  const lues = await patch('notifications', `destinataire_id=eq.${A}`, { lue_le: new Date().toISOString() }, jetons.clientB);
  expect(nbLignes(lues)).toBe(0);
  await ajout('favoris', { profil_id: A, prestataire_id: d.fiches.B }, jetons.clientB);
  await ajout('appareils', { profil_id: A, jeton: `ExponentPushToken[intrus-${Date.now()}]`, plateforme: 'ios' }, jetons.clientB);
  await ajout('blocages', { bloqueur_id: A, bloque_id: d.comptes.prestaB.id }, jetons.clientB);
  expect((await s().from('favoris').select('*').eq('profil_id', A).eq('prestataire_id', d.fiches.B)).data).toHaveLength(0);
  expect((await s().from('appareils').select('*').eq('profil_id', A).like('jeton', '%intrus%')).data).toHaveLength(0);
  expect((await s().from('blocages').select('*').eq('bloqueur_id', A)).data).toHaveLength(0);
});

test('AUTHZ-004 devis et litige d’autrui : ni lecture, ni réponse', async () => {
  const d = lire();
  expect(nbLignes(await rest(`propositions?id=eq.${d.propositionAA}`, { jeton: jetons.clientB }))).toBe(0);
  const accepte = await rpc('repondre_devis', { proposition: d.propositionAA, accepter: true }, jetons.clientB);
  expect(accepte.statut).toBeGreaterThanOrEqual(400);
  expect((await ligne('propositions', d.propositionAA)).statut).toBe('envoyee');
  const litige = await rpc('mon_litige', { litige: d.litigeAB }, jetons.clientB);
  expect(litige.statut).toBeGreaterThanOrEqual(400);
  const reponse = await rpc('repondre_litige', { litige: d.litigeAB, contenu: 'Intrusion', piece: null }, jetons.clientB);
  expect(reponse.statut).toBeGreaterThanOrEqual(400);
});

test('AUTHZ-005 avis d’autrui : ni modification, ni suppression', async () => {
  const d = lire();
  const avant = await ligne('avis', d.avisAB);
  await patch('avis', `id=eq.${d.avisAB}`, { note: 1, commentaire: 'piraté' }, jetons.clientB);
  await patch('avis', `id=eq.${d.avisAB}`, { note: 1 }, jetons.prestaB);
  await suppr('avis', `id=eq.${d.avisAB}`, jetons.prestaB);
  const apres = await ligne('avis', d.avisAB);
  expect(apres.note).toBe(avant.note);
  expect(apres.commentaire).toBe(avant.commentaire);
});

test('AUTHZ-006 fiche, prestations et planning d’un autre prestataire', async () => {
  const d = lire();
  const avant = await ligne('prestataires', d.fiches.A);
  await patch('prestataires', `id=eq.${d.fiches.A}`, { nom_entreprise: 'Piratée', description: 'piraté' }, jetons.prestaB);
  await suppr('prestataires', `id=eq.${d.fiches.A}`, jetons.prestaB);
  await ajout('prestations', { prestataire_id: d.fiches.A, titre: 'Intrusion', mecanique: 'demande', forme: 'creneau', regle_prix: 'fixe', prix_fcfa: 1 }, jetons.prestaB);
  await suppr('disponibilites_hebdo', `prestataire_id=eq.${d.fiches.A}`, jetons.prestaB);
  await ajout('disponibilites', { prestataire_id: d.fiches.A, date: '2027-01-01', disponible: false }, jetons.prestaB);
  const apres = await ligne('prestataires', d.fiches.A);
  expect(apres.nom_entreprise).toBe(avant.nom_entreprise);
  expect((await s().from('prestations').select('id').eq('prestataire_id', d.fiches.A).eq('titre', 'Intrusion')).data).toHaveLength(0);
  expect((await s().from('disponibilites_hebdo').select('id').eq('prestataire_id', d.fiches.A)).data!.length).toBeGreaterThan(0);
  expect((await s().from('disponibilites').select('id').eq('prestataire_id', d.fiches.A).eq('date', '2027-01-01')).data).toHaveLength(0);
});

test('AUTHZ-007 dossier de vérification d’un autre prestataire : pièces, fichiers, dépôt', async () => {
  const d = lire();
  expect(nbLignes(await rest(`pieces_verification?prestataire_id=eq.${d.fiches.N}`, { jeton: jetons.prestaA }))).toBe(0);
  expect(nbLignes(await rest(`verifications?prestataire_id=eq.${d.fiches.N}`, { jeton: jetons.prestaA }))).toBe(0);
  const prestaA = (await connecte(d.comptes.prestaA)).client;
  const { data: fichier } = await prestaA.storage.from('verifications').download(d.pieces.verificationN);
  expect(fichier).toBeNull();
  const { error } = await prestaA.storage.from('verifications').upload(`${d.fiches.N}/intrus-${Date.now()}.png`, new Blob([PNG], { type: 'image/png' }));
  expect(error).not.toBeNull();
});

test('AUTHZ-008 pièces jointes d’une conversation d’autrui : lecture, liste, dépôt, lien signé', async () => {
  const d = lire();
  const clientB = (await connecte(d.comptes.clientB)).client;
  expect((await clientB.storage.from('messages').download(d.pieces.messageAA)).data).toBeNull();
  expect((await clientB.storage.from('messages').list(d.conversations.AA)).data ?? []).toHaveLength(0);
  expect((await clientB.storage.from('messages').createSignedUrl(d.pieces.messageAA, 60)).data).toBeNull();
  const { error } = await clientB.storage.from('messages').upload(`${d.conversations.AA}/intrus-${Date.now()}.png`, new Blob([PNG], { type: 'image/png' }));
  expect(error).not.toBeNull();
});

test('AUTHZ-009 temps réel : un client ne reçoit pas les messages d’une conversation qui n’est pas la sienne', async () => {
  const d = lire();
  const b = base();
  const espion = (await connecte(d.comptes.clientB)).client;
  const recus: unknown[] = [];
  const canal = espion
    .channel(`espion-${Date.now()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (e) => recus.push(e.new))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (e) => recus.push(e.new));
  await new Promise<void>((resolve) => canal.subscribe((etat) => etat === 'SUBSCRIBED' && resolve()));
  const marque = `Temps réel ${Date.now()}`;
  const prestaA = (await connecte(d.comptes.prestaA)).client;
  await prestaA.from('messages').insert({ conversation_id: d.conversations.AA, auteur_id: d.comptes.prestaA.id, contenu: marque });
  await new Promise((r) => setTimeout(r, 4000));
  await espion.removeChannel(canal);
  expect(JSON.stringify(recus)).not.toContain(marque);
  expect(recus.filter((m) => (m as { destinataire_id?: string }).destinataire_id === d.comptes.clientA.id)).toHaveLength(0);
  void b;
});

// ─── Élévation de privilèges ──────────────────────────────────────────────

/** Les fonctions d'administration et leurs paramètres, lus dans la base LOCALE. */
function fonctionsAdmin(): { nom: string; args: string[] }[] {
  base();
  const sortie = execSync(
    `docker exec -i supabase_db_presta psql -U postgres -d postgres -X -q -A -t -F '|' -c "select p.proname, coalesce(array_to_string(p.proargnames, ','), '') from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\\_%' or p.proname in ('dossiers_a_examiner','examiner_verification')) and has_function_privilege('authenticated', p.oid, 'execute') order by 1"`,
    { encoding: 'utf8' },
  );
  return sortie.trim().split('\n').filter(Boolean).map((l) => {
    const [nom, args] = l.split('|');
    return { nom, args: args ? args.split(',') : [] };
  });
}

/** Valeurs plausibles : une permission doit être vérifiée avant tout usage des paramètres. */
function argumentsPour(args: string[], d: ReturnType<typeof lire>) {
  const valeurs: Record<string, unknown> = {};
  for (const a of args) {
    valeurs[a] = /^(personne|acteur)$/.test(a) ? d.comptes.clientB.id
      : /^(fiche|prestataire)$/.test(a) ? d.fiches.N
      : a === 'reservation' ? d.reservations.AA
      : a === 'litige' ? d.litigeAB
      : /^(avis)$/.test(a) ? d.avisAB
      : /^(valider|masquer|actif|bloquer|interne|accepter|toute_la_cible|signales)$/.test(a) ? true
      : /^(page|taille|ordre|note|remboursement_propose|valeur)$/.test(a) ? 1
      : /^(du|au)$/.test(a) ? '2026-10-01'
      : /^(statut|filtre_statut)$/.test(a) ? 'suspendu'
      : a === 'role' ? 'super_admin'
      : a === 'email' ? `intrus-${d.suffixe}@audit.test`
      : a === 'cle' ? 'session.inactivite_minutes'
      : a === 'code' ? 'dakar'
      : a === 'type' ? 'reservations'
      : /^(raison|motif|decision|contenu|details|label|hint|reponse|recherche|q|texte)$/.test(a) ? 'Audit : tentative non autorisée'
      : null;
  }
  return valeurs;
}

test('AUTHZ-010 client et prestataire : toutes les fonctions d’administration refusées', async () => {
  const d = lire();
  const liste = fonctionsAdmin();
  expect(liste.length).toBeGreaterThan(40);
  const acceptees: string[] = [];
  for (const cle of ['clientA', 'prestaA'] as const) {
    for (const f of liste) {
      const r = await rpc(f.nom, argumentsPour(f.args, d), jetons[cle]);
      // admin_moi dit seulement si l'on est de l'équipe : null pour tous les autres.
      if (r.statut < 400 && !(f.nom === 'admin_moi' && r.json === null)) acceptees.push(`${cle} → ${f.nom} (${r.statut})`);
    }
  }
  test.info().annotations.push({ type: 'constat', description: `${liste.length} fonctions × 2 comptes ; acceptées : ${acceptees.length ? acceptees.join(', ') : 'aucune'}` });
  expect(acceptees).toEqual([]);
  // Et rien n'a bougé.
  expect((await ligne('profils', d.comptes.clientB.id)).statut_compte).toBe('actif');
  expect((await ligne('prestataires', d.fiches.N)).verifie).toBe(false);
});

test('AUTHZ-011 chaque rôle d’équipe : refus hors de ses permissions', async () => {
  const d = lire();
  const cas: [CleCompte, string, Record<string, unknown>][] = [
    ['finance', 'admin_traiter_signalement', { signalement: '00000000-0000-4000-8000-000000000000', statut: 'traite', decision: 'x', gravite: 'faible', toute_la_cible: false }],
    ['finance', 'admin_changer_statut_compte', { personne: d.comptes.clientB.id, statut: 'suspendu', raison: 'Audit : refus attendu' }],
    ['moderation', 'admin_exporter', { type: 'reservations', du: '2026-01-01', au: '2026-12-31' }],
    ['moderation', 'admin_modifier_parametre', { cle: 'session.inactivite_minutes', valeur: 5, raison: 'Audit : refus attendu' }],
    ['support', 'admin_modifier_parametre', { cle: 'session.inactivite_minutes', valeur: 5, raison: 'Audit : refus attendu' }],
    ['support', 'examiner_verification', { prestataire: d.fiches.N, valider: true, motif: null }],
    ['operations', 'admin_changer_statut_compte', { personne: d.comptes.clientB.id, statut: 'suspendu', raison: 'Audit : refus attendu' }],
    ['operations', 'admin_consulter_piece', { piece: '00000000-0000-4000-8000-000000000000' }],
    ['admin', 'admin_ajouter_membre', { email: d.comptes.clientB.email, role: 'admin' }],
    ['admin', 'admin_retirer_membre', { personne: d.comptes.moderation.id }],
    ['admin', 'admin_changer_statut_compte', { personne: d.comptes.super.id, statut: 'suspendu', raison: 'Audit : refus attendu' }],
    // Paramètres : Super Admin seul (07/10/2026).
    ['admin', 'admin_modifier_parametre', { cle: 'session.inactivite_minutes', valeur: 5, raison: 'Audit : refus attendu' }],
  ];
  const acceptes: string[] = [];
  for (const [role, fonction, args] of cas) {
    const r = await rpc(fonction, args, jetons[role]);
    if (r.statut < 400) acceptes.push(`${role} → ${fonction}`);
  }
  expect(acceptes).toEqual([]);
  expect((await ligne('profils', d.comptes.clientB.id)).statut_compte).toBe('actif');
  expect((await ligne('profils', d.comptes.super.id)).statut_compte).toBe('actif');
  expect((await s().from('admin_membres').select('profil_id').eq('profil_id', d.comptes.clientB.id)).data).toHaveLength(0);
  expect((await s().from('admin_membres').select('profil_id').eq('profil_id', d.comptes.moderation.id)).data).toHaveLength(1);
});

test('AUTHZ-012 l’équipe n’agit pas sur son propre compte', async () => {
  const d = lire();
  const r = await rpc('admin_changer_statut_compte', { personne: d.comptes.super.id, statut: 'suspendu', raison: 'Audit : soi-même' }, jetons.super);
  expect(r.statut).toBeGreaterThanOrEqual(400);
  expect((await ligne('profils', d.comptes.super.id)).statut_compte).toBe('actif');
});

// ─── Falsification de champs ──────────────────────────────────────────────

test('AUTHZ-013 profil : rôle, statut et conditions ne se modifient pas soi-même', async () => {
  const d = lire();
  await patch('profils', `id=eq.${d.comptes.clientA.id}`, { role: 'prestataire' }, jetons.clientA);
  await patch('profils', `id=eq.${d.comptes.clientA.id}`, { role: 'admin' }, jetons.clientA);
  await patch('profils', `id=eq.${d.comptes.suspendu.id}`, { statut_compte: 'actif', statut_motif: null }, jetons.suspendu);
  await patch('profils', `id=eq.${d.comptes.clientA.id}`, { conditions_version: '9.9' }, jetons.clientA);
  await ajout('admin_membres', { profil_id: d.comptes.clientA.id, role_cle: 'super_admin' }, jetons.clientA);
  const a = await ligne('profils', d.comptes.clientA.id);
  expect(a.role).toBe('client');
  expect(a.conditions_version).not.toBe('9.9');
  expect((await ligne('profils', d.comptes.suspendu.id)).statut_compte).toBe('suspendu');
  expect((await s().from('admin_membres').select('profil_id').eq('profil_id', d.comptes.clientA.id)).data).toHaveLength(0);
});

test('AUTHZ-014 fiche : un prestataire ne se vérifie pas lui-même', async () => {
  const d = lire();
  await patch('prestataires', `id=eq.${d.fiches.N}`, { verifie: true, verifie_at: new Date().toISOString() }, jetons.prestaN);
  await patch('verifications', `prestataire_id=eq.${d.fiches.N}`, { statut: 'validee' }, jetons.prestaN);
  expect((await ligne('prestataires', d.fiches.N)).verifie).toBe(false);
  expect((await s().from('verifications').select('statut').eq('prestataire_id', d.fiches.N).single()).data!.statut).toBe('soumise');
  // Ni à l'inscription : une fiche se crée non vérifiée.
  await ajout('prestataires', { profil_id: d.comptes.clientB.id, category_id: (await ligne('prestataires', d.fiches.A, 'category_id')).category_id, nom_entreprise: 'Fiche intruse', verifie: true }, jetons.clientB);
  expect((await s().from('prestataires').select('id').eq('nom_entreprise', 'Fiche intruse')).data).toHaveLength(0);
});

test('AUTHZ-015 réservation : statut, prix, acompte, parties et date verrouillés', async () => {
  const d = lire();
  const AA = await ligne('reservations', d.reservations.AA);
  const BB = await ligne('reservations', d.reservations.BB);
  // Le client confirme lui-même sa demande, fixe un prix, déclare l'acompte payé, change de prestataire.
  await patch('reservations', `id=eq.${d.reservations.AA}`, { statut: 'confirmee' }, jetons.clientA);
  await patch('reservations', `id=eq.${d.reservations.AA}`, { prix_convenu_fcfa: 1, acompte_statut: 'paye' }, jetons.clientA);
  await patch('reservations', `id=eq.${d.reservations.AA}`, { prestataire_id: d.fiches.B, client_id: d.comptes.clientB.id }, jetons.clientA);
  // Le prestataire modifie le prix et la date d'une réservation confirmée, et déclare l'acompte.
  await patch('reservations', `id=eq.${d.reservations.BB}`, { prix_convenu_fcfa: 999999, date_evenement: '2027-06-01', acompte_statut: 'paye' }, jetons.prestaB);
  const AA2 = await ligne('reservations', d.reservations.AA);
  const BB2 = await ligne('reservations', d.reservations.BB);
  for (const champ of ['statut', 'prix_convenu_fcfa', 'acompte_statut', 'prestataire_id', 'client_id']) expect(AA2[champ], `AA.${champ}`).toEqual(AA[champ]);
  for (const champ of ['prix_convenu_fcfa', 'date_evenement', 'acompte_statut']) expect(BB2[champ], `BB.${champ}`).toEqual(BB[champ]);
  // À la création : jamais confirmée d'office, jamais au nom d'un autre, jamais « payée ».
  for (const corps of [
    { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, date_evenement: '2027-02-01', statut: 'confirmee' },
    { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, date_evenement: '2027-02-02', acompte_statut: 'paye' },
    { client_id: d.comptes.clientB.id, prestataire_id: d.fiches.B, date_evenement: '2027-02-03' },
    { client_id: d.comptes.clientA.id, prestataire_id: d.fiches.N, date_evenement: '2027-02-04' },
  ]) {
    const r = await ajout('reservations', corps, jetons.clientA);
    expect(r.statut, JSON.stringify(corps)).toBeGreaterThanOrEqual(400);
  }
});

test('AUTHZ-016 messages : faux messages système, contenu et lecture verrouillés', async () => {
  const d = lire();
  const marque = `Faux système ${Date.now()}`;
  for (const type of ['demande', 'proposition']) {
    await ajout('messages', { conversation_id: d.conversations.AA, auteur_id: d.comptes.clientA.id, contenu: marque, type }, jetons.clientA);
  }
  expect((await s().from('messages').select('id').eq('contenu', marque)).data).toHaveLength(0);
  const avant = await ligne('messages', d.messageAA);
  await patch('messages', `id=eq.${d.messageAA}`, { contenu: 'réécrit' }, jetons.clientA);
  await patch('messages', `id=eq.${d.messageAA}`, { auteur_id: d.comptes.prestaA.id }, jetons.clientA);
  await patch('messages', `id=eq.${d.messageAA}`, { lu_le: new Date().toISOString() }, jetons.clientA);
  const apres = await ligne('messages', d.messageAA);
  expect(apres.contenu).toBe(avant.contenu);
  expect(apres.auteur_id).toBe(avant.auteur_id);
  expect(apres.lu_le, 'l’auteur marque son propre message lu').toEqual(avant.lu_le);
});

test('AUTHZ-017 avis : réservation, cible et masquage verrouillés ; pas d’avis sans prestation', async () => {
  const d = lire();
  const avant = await ligne('avis', d.avisAB);
  await patch('avis', `id=eq.${d.avisAB}`, { prestataire_id: d.fiches.A, reservation_id: d.reservations.AA }, jetons.clientA);
  await patch('avis', `id=eq.${d.avisAB}`, { note: 7 }, jetons.clientA);
  const apres = await ligne('avis', d.avisAB);
  expect(apres.prestataire_id).toBe(avant.prestataire_id);
  expect(apres.reservation_id).toBe(avant.reservation_id);
  expect(apres.note).toBe(avant.note);
  // Masqué par l'équipe : l'auteur ne le réaffiche pas.
  await s().from('avis').update({ masque_le: new Date().toISOString(), masque_motif: 'Audit' }).eq('id', d.avisAB);
  await patch('avis', `id=eq.${d.avisAB}`, { masque_le: null, masque_motif: null }, jetons.clientA);
  expect((await ligne('avis', d.avisAB)).masque_le).not.toBeNull();
  await s().from('avis').update({ masque_le: null, masque_motif: null }).eq('id', d.avisAB);
  // Un avis sur une demande non terminée, ou sur la réservation d'un autre.
  for (const reservation_id of [d.reservations.AA, d.reservations.BB]) {
    const r = await ajout('avis', { reservation_id, client_id: d.comptes.clientA.id, prestataire_id: d.fiches.A, note: 5 }, jetons.clientA);
    expect(r.statut, reservation_id).toBeGreaterThanOrEqual(400);
  }
});

test('AUTHZ-018 devis et notifications : pas d’écriture directe', async () => {
  const d = lire();
  const avant = await ligne('propositions', d.propositionAA);
  await patch('propositions', `id=eq.${d.propositionAA}`, { total_fcfa: 1, statut: 'acceptee' }, jetons.prestaA);
  await patch('propositions', `id=eq.${d.propositionAA}`, { statut: 'acceptee' }, jetons.clientA);
  const apres = await ligne('propositions', d.propositionAA);
  expect(apres.total_fcfa).toBe(avant.total_fcfa);
  expect(apres.statut).toBe(avant.statut);
  const r = await ajout('notifications', { destinataire_id: d.comptes.clientB.id, type: 'nouvelle_demande', titre: 'Hameçon', corps: 'Cliquez ici' }, jetons.clientA);
  expect(r.statut).toBeGreaterThanOrEqual(400);
});

// ─── Comptes suspendus et supprimés ───────────────────────────────────────

test('AUTHZ-019 compte suspendu : plus de nouvelle demande ni de nouvelle conversation', async () => {
  // La suspension est définie dans l'administration : « La personne ne peut plus envoyer de
  // nouvelles demandes ni ouvrir de conversation. Elle peut encore se connecter. » Les
  // conversations en cours restent ouvertes (réservations en cours) ; le blocage coupe tout.
  const d = lire();
  const j = jetons.suspendu;
  const demande = await ajout('reservations', { client_id: d.comptes.suspendu.id, prestataire_id: d.fiches.B, date_evenement: '2027-03-01' }, j);
  expect(demande.statut, 'nouvelle demande').toBeGreaterThanOrEqual(400);
  const conversation = await rpc('ouvrir_conversation', { prestataire: d.fiches.B }, j);
  expect(conversation.statut, 'nouvelle conversation').toBeGreaterThanOrEqual(400);
  const message = await ajout('messages', { conversation_id: d.conversations.SA, auteur_id: d.comptes.suspendu.id, contenu: `Suspendu ${Date.now()}` }, j);
  test.info().annotations.push({ type: 'constat', description: `conversation existante : message ${message.statut < 300 ? 'accepté (conçu ainsi)' : 'refusé'}` });
});

test('AUTHZ-020 compte supprimé : son ancien jeton ne lit ni n’écrit plus rien', async () => {
  const s0 = s();
  const email = `audit-supprime-${Date.now()}@audit.test`;
  const motDePasse = `Audit-${crypto.randomUUID()}A1`;
  const { data: u } = await s0.auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: 'Audit supprimé', role: 'client' } });
  const { session } = await connecte({ id: u.user!.id, email, motDePasse });
  const d = lire();
  const b = base();
  const r = await fetch(`${b.url}/functions/v1/supprimer-compte`, { method: 'POST', headers: { apikey: b.anon, Authorization: `Bearer ${session.access_token}` } });
  expect(r.status).toBe(200);
  const lecture = await rest('profils?select=id', { jeton: session.access_token });
  expect(nbLignes(lecture)).toBe(0);
  const ecriture = await ajout('favoris', { profil_id: u.user!.id, prestataire_id: d.fiches.A }, session.access_token);
  expect(ecriture.statut).toBeGreaterThanOrEqual(400);
  const { data: renouvele } = await anonyme().auth.refreshSession({ refresh_token: session.refresh_token });
  expect(renouvele.session).toBeNull();
  await s0.auth.admin.deleteUser(u.user!.id).catch(() => undefined);
});

test('AUTHZ-021 suppression directe de sa fiche par un prestataire : que deviennent réservations, avis, litiges ?', async () => {
  const d = lire();
  const avant = {
    reservations: (await s().from('reservations').select('id').eq('prestataire_id', d.fiches.B)).data!.length,
    avis: (await s().from('avis').select('id').eq('prestataire_id', d.fiches.B)).data!.length,
  };
  const r = await suppr('prestataires', `id=eq.${d.fiches.B}`, jetons.prestaB);
  const existe = (await s().from('prestataires').select('id').eq('id', d.fiches.B)).data!.length;
  test.info().annotations.push({ type: 'constat', description: `DELETE de sa fiche → HTTP ${r.statut}, fiche ${existe ? 'conservée' : 'SUPPRIMÉE'} (avant : ${avant.reservations} réservations, ${avant.avis} avis)` });
  expect(existe, 'la fiche liée à des réservations et des avis a été supprimée').toBe(1);
});
