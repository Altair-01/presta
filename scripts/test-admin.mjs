// Espace administrateur : rôles, permissions, règles d'accès, journal.
// Base LOCALE uniquement ; le blocage de connexion demande `supabase functions serve`.
//   set -a; eval "$(supabase status -o env)"; set +a; node scripts/test-admin.mjs
import { createClient } from '@supabase/supabase-js';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!API_URL?.startsWith('http://127.0.0.1')) throw new Error('Base locale uniquement');

const service = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let echecs = 0;
let total = 0;
const verifier = (ok, libelle) => {
  total++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${libelle}`);
  if (!ok) echecs++;
};
const refuse = (r) => !!r.error && (r.error.code === '42501' || r.error.hint === 'permission_refusee' || r.error.hint === 'non_autorise');
const client = () => createClient(API_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const crees = [];
const t0 = Date.now();

async function compte(nom, role = 'client') {
  const email = `ta-${nom}-${t0}@audit.test`;
  const motDePasse = `Ta-${crypto.randomUUID()}A1`;
  const { data, error } = await service.auth.admin.createUser({
    email, password: motDePasse, email_confirm: true, user_metadata: { nom_complet: `Test ${nom}`, role },
  });
  if (error) throw error;
  crees.push(data.user.id);
  const c = client();
  const { error: e } = await c.auth.signInWithPassword({ email, password: motDePasse });
  if (e) throw e;
  return { id: data.user.id, email, motDePasse, c };
}
async function membre(personne, role) {
  const { error } = await service.from('admin_membres').insert({ profil_id: personne.id, role_cle: role });
  if (error) throw error;
}
async function journal(action, ressourceId) {
  const { data } = await service.from('journal_admin').select('*').eq('action', action).eq('ressource_id', ressourceId).order('id', { ascending: false }).limit(1);
  return data?.[0] ?? null;
}

try {
  const SA = await compte('super');
  const FIN = await compte('finance');
  const MOD = await compte('moderation');
  const OPS = await compte('operations');
  const X = await compte('client');
  const P = await compte('presta', 'prestataire');
  await membre(SA, 'super_admin');
  await membre(FIN, 'finance');
  await membre(MOD, 'moderation');
  await membre(OPS, 'operations');

  const { data: cat } = await service.from('categories').select('id').not('parent_id', 'is', null).limit(1).single();
  const { data: fiche, error: eF } = await service
    .from('prestataires').insert({ profil_id: P.id, category_id: cat.id, nom_entreprise: `Atelier Audit ${t0}`, verifie: false })
    .select('id').single();
  if (eF) throw eF;
  await service.from('verifications').upsert({ prestataire_id: fiche.id, statut: 'soumise', soumise_le: new Date().toISOString() });
  const chemin = `${fiche.id}/identite_recto-${t0}.jpg`;
  await service.storage.from('verifications').upload(chemin, new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }));
  const { data: piece } = await service.from('pieces_verification').insert({ prestataire_id: fiche.id, type: 'identite_recto', chemin }).select('id').single();
  const demain = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const { data: resa, error: eR } = await service
    .from('reservations').insert({ client_id: X.id, prestataire_id: fiche.id, date_evenement: demain, statut: 'en_attente' })
    .select('id').single();
  if (eR) throw eR;
  await service.from('profils_contact').upsert({ profil_id: X.id, telephone: '+221770000000' });

  // ── Anonyme et utilisateur ordinaire : tout est refusé ──
  const anonyme = client();
  const moiAnon = await anonyme.rpc('admin_moi');
  verifier(!moiAnon.data, 'anonyme : admin_moi ne renvoie rien');
  verifier(!!(await anonyme.rpc('admin_tableau_de_bord', { du: '2026-01-01', au: '2026-12-31' })).error, 'anonyme : tableau de bord refusé');

  const appelsAdmin = [
    ['admin_tableau_de_bord', { du: '2026-01-01', au: '2026-12-31' }],
    ['admin_actions_requises', {}],
    ['admin_utilisateurs', {}],
    ['admin_utilisateur', { personne: SA.id }],
    ['admin_contact', { personne: SA.id }],
    ['admin_prestataires', {}],
    ['admin_prestataire', { fiche: fiche.id }],
    ['admin_reservations', {}],
    ['admin_reservation', { reservation: resa.id }],
    ['admin_annuler_reservation', { reservation: resa.id, raison: 'tentative' }],
    ['admin_changer_statut_compte', { personne: SA.id, statut: 'suspendu', raison: 'tentative' }],
    ['admin_equipe', {}],
    ['admin_ajouter_membre', { email: X.email, role: 'super_admin' }],
    ['admin_journal', {}],
    ['admin_consulter_piece', { piece: piece.id }],
    ['admin_recherche', { q: 'test' }],
    ['examiner_verification', { prestataire: fiche.id, valider: true }],
  ];
  let tousRefuses = true;
  for (const [f, p] of appelsAdmin) {
    const r = await X.c.rpc(f, p);
    if (!refuse(r)) {
      tousRefuses = false;
      console.log('   non refusé :', f, r.error ?? 'OK');
    }
  }
  verifier(tousRefuses, `utilisateur ordinaire : les ${appelsAdmin.length} fonctions d'administration refusent`);
  verifier(!!(await X.c.rpc('admin_bloquer', { acteur: SA.id, personne: X.id, bloquer: true, raison: 'tentative' })).error, 'admin_bloquer non appelable par un utilisateur');
  verifier(!!(await X.c.rpc('permission_de', { personne: SA.id, permission: 'users.read' })).error, 'permission_de non appelable par un utilisateur');
  verifier(!!(await X.c.rpc('journaliser', { action: 'faux', ressource: 'x', ressource_id: 'x' })).error, 'journaliser non appelable par un utilisateur');

  for (const table of ['admin_membres', 'admin_roles', 'admin_permissions', 'admin_role_permissions', 'journal_admin']) {
    const r = await X.c.from(table).select('*').limit(1);
    verifier(!!r.error || (r.data ?? []).length === 0, `lecture directe refusée : ${table}`);
  }
  verifier(!!(await X.c.from('admin_membres').insert({ profil_id: X.id, role_cle: 'super_admin' })).error, 'impossible de s’ajouter soi-même à l’équipe');
  const soiStatut = await X.c.from('profils').update({ statut_compte: 'actif', statut_motif: 'x' }).eq('id', X.id).select();
  verifier(!!soiStatut.error, 'impossible de changer son propre statut de compte');
  const soiRole = await X.c.from('profils').update({ role: 'admin' }).eq('id', X.id).select();
  verifier(!!soiRole.error, 'impossible de se donner un autre rôle');
  verifier((await SA.c.from('journal_admin').select('*').limit(1)).data?.length === 0 || !!(await SA.c.from('journal_admin').select('*').limit(1)).error, 'même un Super Admin ne lit pas le journal en direct (seulement par fonction)');

  // ── Permissions par rôle ──
  const moiFin = (await FIN.c.rpc('admin_moi')).data;
  verifier(moiFin?.role === 'finance' && moiFin.permissions.includes('payments.read') && !moiFin.permissions.includes('users.read'), 'Finance : permissions attendues');
  verifier(!(await FIN.c.rpc('admin_reservations', {})).error, 'Finance : lit les réservations');
  verifier(refuse(await FIN.c.rpc('admin_utilisateurs', {})), 'Finance : ne lit pas les utilisateurs');
  verifier(refuse(await FIN.c.rpc('examiner_verification', { prestataire: fiche.id, valider: true })), 'Finance : ne valide pas de dossier');
  const urlFin = await FIN.c.storage.from('verifications').createSignedUrl(chemin, 60);
  verifier(!!urlFin.error, 'Finance : aucun accès aux pièces d’identité');
  verifier(refuse(await MOD.c.rpc('admin_changer_statut_compte', { personne: X.id, statut: 'suspendu', raison: 'test moderation' })), 'Modération : ne suspend pas un client (users.write)');
  verifier(!(await MOD.c.rpc('admin_utilisateurs', {})).error, 'Modération : lit les utilisateurs');
  verifier(refuse(await OPS.c.rpc('admin_equipe', {})), 'Opérations : ne gère pas l’équipe');
  verifier(refuse(await SA.c.rpc('admin_bloquer', { acteur: SA.id, personne: X.id, bloquer: true, raison: 'direct' })) || !!(await SA.c.rpc('admin_bloquer', { acteur: SA.id, personne: X.id, bloquer: true, raison: 'direct' })).error, 'Super Admin : admin_bloquer réservée au serveur');

  // ── Validation d'un dossier (Opérations) + journal ──
  const urlOps = await OPS.c.storage.from('verifications').createSignedUrl(chemin, 60);
  verifier(!urlOps.error, 'Opérations : accède aux pièces');
  const consult = await OPS.c.rpc('admin_consulter_piece', { piece: piece.id });
  verifier(consult.data === chemin && !!(await journal('document.consulter', fiche.id)), 'consultation d’une pièce journalisée');
  verifier(!(await OPS.c.rpc('examiner_verification', { prestataire: fiche.id, valider: true })).error, 'Opérations : valide le dossier');
  const jVal = await journal('prestataire.valider', fiche.id);
  verifier(jVal?.acteur_id === OPS.id && jVal.acteur_role === 'operations' && jVal.resultat === 'succes', 'validation journalisée (auteur, rôle, résultat)');
  verifier(!!jVal?.agent, 'journal : navigateur de l’auteur enregistré');
  const { data: f2 } = await service.from('prestataires').select('verifie').eq('id', fiche.id).single();
  verifier(f2.verifie === true, 'le prestataire est vérifié');

  // ── Téléphone : à la demande, tracé ──
  const tel = await SA.c.rpc('admin_contact', { personne: X.id });
  verifier(tel.data?.telephone === '+221770000000' && !!(await journal('contact.consulter', X.id)), 'téléphone consulté et journalisé');
  const detail = (await SA.c.rpc('admin_utilisateur', { personne: X.id })).data;
  verifier(detail && !('telephone' in detail) && detail.telephone_renseigne === true, 'la fiche utilisateur ne contient pas le téléphone');
  verifier(!JSON.stringify(detail).match(/token|password|encrypted/i), 'aucun jeton ni mot de passe dans la fiche utilisateur');

  // ── Suspension : effets réels ──
  const sansRaison = await SA.c.rpc('admin_changer_statut_compte', { personne: fiche && P.id, statut: 'suspendu', raison: '' });
  verifier(sansRaison.error?.hint === 'raison_requise', 'suspension sans raison refusée');
  verifier(!(await SA.c.rpc('admin_changer_statut_compte', { personne: P.id, statut: 'suspendu', raison: 'Plaintes répétées' })).error, 'Super Admin suspend le prestataire');
  const jSus = await journal('compte.suspendre', P.id);
  verifier(jSus?.raison === 'Plaintes répétées' && jSus.avant?.statut === 'actif' && jSus.apres?.statut === 'suspendu', 'suspension journalisée avec raison, avant et après');
  const recherche = await anonyme.rpc('rechercher_prestataires', { terme: `Atelier Audit ${t0}` });
  verifier((recherche.data ?? []).length === 0, 'prestataire suspendu : absent de la recherche');
  const lectureAnon = await anonyme.from('prestataires').select('id').eq('id', fiche.id);
  verifier((lectureAnon.data ?? []).length === 0, 'prestataire suspendu : fiche invisible des visiteurs');
  const nouvelle = await X.c.from('reservations').insert({ client_id: X.id, prestataire_id: fiche.id, date_evenement: demain });
  verifier(!!nouvelle.error, 'prestataire suspendu : plus de nouvelle demande');
  verifier(!(await SA.c.rpc('admin_changer_statut_compte', { personne: P.id, statut: 'actif', raison: '' })).error, 'réactivation');
  verifier(((await anonyme.rpc('rechercher_prestataires', { terme: `Atelier Audit ${t0}` })).data ?? []).length === 1, 'réactivé : de nouveau dans la recherche');
  verifier(refuse(await SA.c.rpc('admin_changer_statut_compte', { personne: SA.id, statut: 'suspendu', raison: 'soi-même' })) || (await SA.c.rpc('admin_changer_statut_compte', { personne: SA.id, statut: 'suspendu', raison: 'soi-même' })).error?.hint === 'soi_meme', 'impossible de se suspendre soi-même');

  // ── Blocage de connexion (fonction admin-actions) ──
  const bloquer = async (acteur, action, personne, raison) => {
    const { data } = await acteur.c.auth.getSession();
    const r = await fetch(`${API_URL}/functions/v1/admin-actions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session.access_token}`, apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, personne, raison }),
    });
    return { statut: r.status, corps: await r.json().catch(() => ({})) };
  };
  const sonde = await fetch(`${API_URL}/functions/v1/admin-actions`, { method: 'POST' });
  if (sonde.status === 404) {
    console.log('NOTE  admin-actions non servie (supabase functions serve) : tests de blocage ignorés');
  } else {
    const refusFin = await bloquer(FIN, 'bloquer', X.id, 'tentative finance');
    verifier(refusFin.statut === 403, `Finance ne peut pas bloquer (${refusFin.statut})`);
    const jRefus = await journal('compte.bloquer', X.id);
    verifier(jRefus?.resultat === 'refus' && jRefus.acteur_id === FIN.id, 'tentative refusée inscrite au journal');
    const b = await bloquer(SA, 'bloquer', X.id, 'Fraude avérée');
    verifier(b.statut === 200, `Super Admin bloque le compte (${b.statut})`);
    const connexion = await client().auth.signInWithPassword({ email: X.email, password: X.motDePasse });
    verifier(!!connexion.error, 'compte bloqué : connexion refusée');
    const { data: px } = await service.from('profils').select('statut_compte').eq('id', X.id).single();
    verifier(px.statut_compte === 'bloque', 'statut « bloqué » en base');
    verifier((await SA.c.rpc('admin_changer_statut_compte', { personne: X.id, statut: 'actif', raison: '' })).error?.hint === 'debloquer_dabord', 'un compte bloqué ne se réactive pas sans déblocage');
    const d = await bloquer(SA, 'debloquer', X.id, '');
    verifier(d.statut === 200, 'déblocage');
    verifier(!(await client().auth.signInWithPassword({ email: X.email, password: X.motDePasse })).error, 'débloqué : connexion de nouveau possible');
    const usurpation = await bloquer(X, 'bloquer', SA.id, 'usurpation');
    verifier(usurpation.statut === 403, 'un utilisateur ne peut pas bloquer un administrateur');
  }

  // ── Annulation d'une réservation ──
  const ann = await SA.c.rpc('admin_annuler_reservation', { reservation: resa.id, raison: 'Doublon signalé par le client' });
  verifier(!ann.error, 'annulation par l’équipe');
  const { data: rAnn } = await service.from('reservations').select('statut').eq('id', resa.id).single();
  const { data: notifs } = await service.from('notifications').select('destinataire_id').eq('reservation_id', resa.id).eq('type', 'reservation_annulee');
  verifier(rAnn.statut === 'annulee' && (notifs ?? []).length === 2, 'réservation annulée, client et prestataire notifiés');
  verifier(!!(await journal('reservation.annuler', resa.id)), 'annulation journalisée');
  verifier((await SA.c.rpc('admin_annuler_reservation', { reservation: resa.id, raison: 'encore' })).error?.hint === 'deja_close', 'une réservation close ne s’annule pas deux fois');

  // ── Équipe ──
  verifier((await SA.c.rpc('admin_retirer_membre', { personne: SA.id })).error?.hint === 'soi_meme', 'impossible de se retirer soi-même');
  verifier((await SA.c.rpc('admin_changer_role', { personne: SA.id, role: 'support' })).error?.hint === 'soi_meme', 'impossible de changer son propre rôle');
  verifier(!(await SA.c.rpc('admin_ajouter_membre', { email: X.email, role: 'support' })).error, 'ajout d’un membre par e-mail');
  verifier((await SA.c.rpc('admin_ajouter_membre', { email: X.email, role: 'support' })).error?.hint === 'deja_membre', 'pas de double ajout');
  verifier(!(await SA.c.rpc('admin_changer_role', { personne: X.id, role: 'finance' })).error, 'changement de rôle');
  const jRole = await journal('equipe.changer_role', X.id);
  verifier(jRole?.avant?.role === 'support' && jRole.apres?.role === 'finance', 'changement de rôle journalisé (avant/après)');
  verifier(!(await SA.c.rpc('admin_retirer_membre', { personne: X.id })).error, 'retrait d’un membre');
  verifier(!(await X.c.rpc('admin_moi')).data, 'membre retiré : plus aucun accès');

  // ── Journal inaltérable ──
  const { data: une } = await service.from('journal_admin').select('id').limit(1).single();
  verifier(!!(await service.from('journal_admin').update({ raison: 'falsifié' }).eq('id', une.id)).error, 'journal : modification refusée, même avec la clé de service');
  verifier(!!(await service.from('journal_admin').delete().eq('id', une.id)).error, 'journal : suppression refusée, même avec la clé de service');
  const lecture = await SA.c.rpc('admin_journal', { filtre_action: 'compte.suspendre' });
  verifier(!lecture.error && lecture.data.total >= 1, 'Super Admin lit le journal par la fonction');
  verifier(refuse(await FIN.c.rpc('admin_journal', {})), 'Finance ne lit pas le journal');

  // ── Introuvable, recherche ──
  verifier((await SA.c.rpc('admin_reservation', { reservation: crypto.randomUUID() })).error?.code === 'P0002', 'réservation inconnue : introuvable');
  const rech = (await FIN.c.rpc('admin_recherche', { q: 'Test' })).data;
  verifier(rech && !('utilisateurs' in rech) && !('prestataires' in rech) && 'reservations' in rech, 'recherche globale limitée aux permissions (Finance)');
  const pag = (await SA.c.rpc('admin_utilisateurs', { taille: 1000 })).data;
  verifier(pag.taille === 100, 'pagination plafonnée à 100 lignes');

  // ── Un compte qui a agi peut être supprimé ; le journal reste intact ──
  const avantSuppr = await service.from('journal_admin').select('id', { count: 'exact', head: true }).eq('acteur_id', OPS.id);
  const suppr = await service.auth.admin.deleteUser(OPS.id);
  verifier(!suppr.error, `suppression d’un compte ayant agi : possible${suppr.error ? ' — ' + suppr.error.message : ''}`);
  const apresSuppr = await service.from('journal_admin').select('id', { count: 'exact', head: true }).eq('acteur_id', OPS.id);
  verifier((avantSuppr.count ?? 0) > 0 && apresSuppr.count === avantSuppr.count, 'ses entrées du journal sont conservées, auteur compris');
} finally {
  await service.from('reservations').delete().in('client_id', crees);
  const { data: fiches } = await service.from('prestataires').select('id').in('profil_id', crees);
  for (const f of fiches ?? []) {
    const { data: fichiers } = await service.storage.from('verifications').list(f.id);
    if (fichiers?.length) await service.storage.from('verifications').remove(fichiers.map((x) => `${f.id}/${x.name}`));
  }
  for (const id of crees) {
    const { error } = await service.auth.admin.deleteUser(id);
    if (error && !/not found/i.test(error.message)) console.log('NETTOYAGE  compte non supprimé :', id, error.message);
  }
}
console.log(echecs ? `${echecs} échec(s) sur ${total}` : `Tout est passé (${total}).`);
process.exit(echecs ? 1 : 0);
