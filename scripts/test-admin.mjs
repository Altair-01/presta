// Espace administrateur : rôles, permissions, règles d'accès, journal.
// Base LOCALE uniquement ; le blocage de connexion demande `supabase functions serve`.
//   set -a; eval "$(supabase status -o env)"; set +a; node scripts/test-admin.mjs
import { createClient } from '@supabase/supabase-js';
import { facteurEquipe } from './totp.mjs';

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
  // Second facteur exigé de l'équipe (ANO-010) : la session passe en aal2.
  personne.totp = await facteurEquipe(personne.c);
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

  const { data: cat } = await service.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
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
  // Consultation tracée d'abord, signature ensuite, comme le site et l'appli :
  // sans elle, le stockage refuse (migration 20261008100000).
  const direct = await OPS.c.storage.from('verifications').createSignedUrl(chemin, 60);
  verifier(!!direct.error, 'Opérations : aucun lien sur une pièce sans consultation tracée');
  const consult = await OPS.c.rpc('admin_consulter_piece', { piece: piece.id });
  verifier(consult.data === chemin && !!(await journal('document.consulter', fiche.id)), 'consultation d’une pièce journalisée');
  const urlOps = await OPS.c.storage.from('verifications').createSignedUrl(chemin, 60);
  verifier(!urlOps.error, 'Opérations : accède à la pièce consultée');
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

    // ── Second facteur (ANO-010) ──
    const SA1 = { c: client() };
    await SA1.c.auth.signInWithPassword({ email: SA.email, password: SA.motDePasse });
    verifier(refuse(await SA1.c.rpc('admin_equipe')), 'Super Admin sans second facteur : refusé par la base');
    verifier((await SA1.c.rpc('admin_moi')).data?.second_facteur === 'a_verifier', 'Super Admin sans second facteur : code à saisir');
    const sansFacteur = await bloquer(SA1, 'bloquer', X.id, 'Essai sans second facteur');
    verifier(sansFacteur.statut === 403 && sansFacteur.corps.erreur === 'second_facteur', 'admin-actions exige le second facteur');
    verifier((await bloquer(FIN, 'retirer_facteur', MOD.id, 'Téléphone perdu')).statut === 403, 'Finance ne retire pas un facteur');
    verifier((await bloquer(SA, 'retirer_facteur', MOD.id, 'Téléphone perdu')).statut === 200, 'Super Admin retire le facteur d’un membre');
    const { data: facteursMod } = await service.auth.admin.mfa.listFactors({ userId: MOD.id });
    verifier((facteursMod?.factors ?? []).length === 0, 'facteur effacé côté authentification');
    verifier(!!(await journal('equipe.retirer_facteur', MOD.id)), 'retrait du facteur journalisé');
    const MOD2 = { c: client() };
    await MOD2.c.auth.signInWithPassword({ email: MOD.email, password: MOD.motDePasse });
    verifier((await MOD2.c.rpc('admin_moi')).data?.second_facteur === 'a_configurer', 'le membre configurera un nouveau facteur');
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
  // « Introuvable » : code PT404 (rendu en 404 par l'API) et indice `introuvable`, depuis le lot 4.
  const inconnue = (await SA.c.rpc('admin_reservation', { reservation: crypto.randomUUID() })).error;
  verifier(inconnue?.code === 'PT404' && inconnue.hint === 'introuvable', 'réservation inconnue : introuvable');
  const rech = (await FIN.c.rpc('admin_recherche', { q: 'Test' })).data;
  verifier(rech && !('utilisateurs' in rech) && !('prestataires' in rech) && 'reservations' in rech, 'recherche globale limitée aux permissions (Finance)');
  const pag = (await SA.c.rpc('admin_utilisateurs', { taille: 1000 })).data;
  verifier(pag.taille === 100, 'pagination plafonnée à 100 lignes');

  // ════════════ Lot 2 : signalements, modération, avis, catalogue, zones ════════════
  // Remise en état : P actif et vérifié, X client ordinaire.
  await service.from('prestataires').update({ verifie: true, verifie_at: new Date().toISOString() }).eq('id', fiche.id);

  // Signalement d'une fiche par un client
  const s1 = await X.c.rpc('signaler', { cible_type: 'prestataire', cible_id: fiche.id, motif: 'arnaque', details: 'Demande un paiement hors plateforme' });
  verifier(!s1.error && !!s1.data, 'un client signale une fiche');
  const s1bis = await X.c.rpc('signaler', { cible_type: 'prestataire', cible_id: fiche.id, motif: 'spam' });
  verifier(s1bis.data === s1.data, 'signalement idempotent tant qu’il est ouvert');
  verifier((await P.c.rpc('signaler', { cible_type: 'prestataire', cible_id: fiche.id, motif: 'spam' })).error?.hint === 'soi_meme', 'impossible de signaler sa propre fiche');
  verifier(!!(await anonyme.rpc('signaler', { cible_type: 'prestataire', cible_id: fiche.id, motif: 'spam' })).error, 'anonyme : signalement refusé');
  const { data: sig } = await service.from('signalements').select('gravite, cible_profil_id, extrait').eq('id', s1.data).single();
  verifier(sig.gravite === 'haute' && sig.cible_profil_id === P.id, 'arnaque : gravité haute, personne visée reliée');
  verifier((await X.c.from('signalements').select('*')).data?.length === 0 || !!(await X.c.from('signalements').select('*')).error, 'les signalements ne se lisent pas en direct');

  // Message : seulement dans ses propres conversations, et ce message seul
  // La réservation de test a déjà ouvert la conversation client–prestataire.
  const { data: conv } = await service.from('conversations').select('id').eq('client_id', X.id).eq('prestataire_id', fiche.id).single();
  const { data: msg } = await service.from('messages').insert({ conversation_id: conv.id, auteur_id: P.id, contenu: 'Payez-moi directement par Wave, hors appli' }).select('id').single();
  await service.from('messages').insert({ conversation_id: conv.id, auteur_id: P.id, contenu: 'Message privé non signalé' });
  verifier((await MOD.c.rpc('signaler', { cible_type: 'message', cible_id: msg.id, motif: 'arnaque' })).error?.hint === 'introuvable', 'impossible de signaler un message d’une conversation d’autrui');
  const s2 = await X.c.rpc('signaler', { cible_type: 'message', cible_id: msg.id, motif: 'arnaque' });
  verifier(!s2.error, 'le destinataire signale un message reçu');

  // Modération
  const file = (await MOD.c.rpc('admin_signalements', {})).data;
  verifier(file?.lignes?.some((l) => l.id === s2.data), 'Modération : le signalement est dans la file');
  verifier(refuse(await FIN.c.rpc('admin_signalements', {})), 'Finance : pas d’accès à la modération');
  const det = (await MOD.c.rpc('admin_signalement', { signalement: s2.data })).data;
  verifier(det?.signalement?.extrait === 'Payez-moi directement par Wave, hors appli', 'le message signalé est visible, seul');
  verifier(!JSON.stringify(det).includes('Message privé non signalé'), 'le reste de la conversation n’est jamais exposé');
  verifier(!!(await journal('signalement.consulter', s2.data)), 'consultation d’un signalement journalisée');
  verifier((await MOD.c.rpc('admin_traiter_signalement', { signalement: s2.data, statut: 'traite' })).error?.hint === 'raison_requise', 'traitement sans décision refusé');
  verifier(!(await MOD.c.rpc('admin_traiter_signalement', { signalement: s2.data, statut: 'traite', decision: 'Avertissement envoyé au prestataire', gravite: 'critique' })).error, 'Modération traite le signalement');
  const jSig = await journal('signalement.traite', s2.data);
  verifier(jSig?.raison === 'Avertissement envoyé au prestataire' && jSig.apres?.gravite === 'critique', 'décision et gravité journalisées');
  verifier(refuse(await OPS.c.rpc('admin_traiter_signalement', { signalement: s1.data, statut: 'rejete', decision: 'pas de suite' })), 'Opérations : ne traite pas les signalements');

  // Avis : masquer sans modifier
  const passe = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10);
  // Une date passée ne se réserve pas : création à venir, puis clôture par le serveur.
  const bientot = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
  const { data: rt } = await service.from('reservations').insert({ client_id: X.id, prestataire_id: fiche.id, date_evenement: bientot, statut: 'en_attente' }).select('id').single();
  await service.from('reservations').update({ statut: 'terminee', date_evenement: passe }).eq('id', rt.id);
  const { data: av, error: eAv } = await X.c.from('avis').insert({ reservation_id: rt.id, prestataire_id: fiche.id, client_id: X.id, note: 1, commentaire: 'Nul, arnaque' }).select('id').single();
  verifier(!eAv, `le client publie un avis${eAv ? ' : ' + eAv.message : ''}`);
  const statsAvant = (await service.from('prestataires_stats').select('nb_avis').eq('prestataire_id', fiche.id).single()).data;
  verifier(statsAvant?.nb_avis === 1, 'l’avis compte dans la note');
  verifier(!!(await X.c.from('avis').update({ masque_le: new Date().toISOString() }).eq('id', av.id).select()).error, 'un auteur ne peut pas masquer lui-même (champ serveur)');
  verifier(refuse(await OPS.c.rpc('admin_moderer_avis', { avis: av.id, masquer: true, motif: 'tentative ops' })), 'Opérations : lit les avis mais ne les masque pas');
  verifier(!(await MOD.c.rpc('admin_moderer_avis', { avis: av.id, masquer: true, motif: 'Propos injurieux' })).error, 'Modération masque l’avis');
  const pubMasque = await anonyme.from('avis_publics').select('id').eq('id', av.id);
  verifier(!pubMasque.error && pubMasque.data.length === 0, `avis masqué : absent de la fiche publique${pubMasque.error ? ' — ' + pubMasque.error.message : ''}`);
  const dirMasque = await anonyme.from('avis').select('id').eq('id', av.id);
  verifier(!dirMasque.error && dirMasque.data.length === 0, 'avis masqué : illisible en direct par un visiteur');
  verifier(((await X.c.from('avis').select('commentaire').eq('id', av.id)).data ?? [])[0]?.commentaire === 'Nul, arnaque', 'avis masqué : intact et visible par son auteur');
  verifier((await service.from('prestataires_stats').select('nb_avis').eq('prestataire_id', fiche.id).single()).data?.nb_avis === 0, 'avis masqué : ne compte plus dans la note');
  verifier(!!(await journal('avis.masquer', av.id)), 'masquage journalisé');
  verifier(!(await MOD.c.rpc('admin_moderer_avis', { avis: av.id, masquer: false, motif: 'Recours accepté' })).error, 'restauration');
  const pubRest = await anonyme.from('avis_publics').select('id').eq('id', av.id);
  verifier(!pubRest.error && pubRest.data.length === 1, `avis restauré : de nouveau public${pubRest.error ? ' — ' + pubRest.error.message : ''}`);

  // Catalogue : créer, désactiver → effets réels
  const { data: fam } = await service.from('categories').select('id').is('parent_id', null).limit(1).single();
  const cree = await OPS.c.rpc('admin_enregistrer_categorie', { categorie: null, parent: fam.id, label: `Métier test ${t0}`, hint: 'essai' });
  verifier(!cree.error && !!cree.data, 'Opérations crée un métier');
  verifier(!!(await journal('catalogue.creer', cree.data)), 'création journalisée');
  verifier((await OPS.c.rpc('admin_enregistrer_categorie', { categorie: null, parent: cree.data, label: 'Trop profond' })).error?.hint === 'niveau_invalide', 'pas de troisième niveau');
  verifier(refuse(await FIN.c.rpc('admin_enregistrer_categorie', { categorie: null, parent: fam.id, label: 'Finance' })), 'Finance : ne modifie pas le catalogue');
  const { data: metierP } = await service.from('prestataires').select('category_id').eq('id', fiche.id).single();
  verifier((await OPS.c.rpc('admin_activer_categorie', { categorie: metierP.category_id, actif: false, raison: '' })).error?.hint === 'raison_requise', 'désactivation sans raison refusée');
  verifier(!(await OPS.c.rpc('admin_activer_categorie', { categorie: metierP.category_id, actif: false, raison: 'Métier retiré (test)' })).error, 'désactivation d’un métier');
  const catInv = await anonyme.from('categories').select('id').eq('id', metierP.category_id);
  verifier(!catInv.error && catInv.data.length === 0, 'métier désactivé : invisible des applications');
  verifier(((await anonyme.rpc('rechercher_prestataires', { terme: `Atelier Audit ${t0}` })).data ?? []).length === 0, 'métier désactivé : ses fiches sortent de la recherche');
  await OPS.c.rpc('admin_activer_categorie', { categorie: metierP.category_id, actif: true, raison: '' });
  verifier(((await anonyme.rpc('rechercher_prestataires', { terme: `Atelier Audit ${t0}` })).data ?? []).length === 1, 'métier réactivé : de retour dans la recherche');
  await service.from('categories').delete().eq('id', cree.data);

  // Zones
  const { data: reg } = await service.from('prestataires').select('region').eq('id', fiche.id).single();
  verifier(!(await OPS.c.rpc('admin_activer_region', { code: reg.region, actif: false, raison: 'Région suspendue (test)' })).error, 'désactivation d’une région');
  const regInv = await anonyme.from('regions').select('code').eq('code', reg.region);
  verifier(!regInv.error && regInv.data.length === 0, `région désactivée : invisible des applications${regInv.error ? ' — ' + regInv.error.message : ''}`);
  verifier(((await anonyme.rpc('rechercher_prestataires', { terme: `Atelier Audit ${t0}` })).data ?? []).length === 0, 'région désactivée : ses fiches sortent de la recherche');
  await OPS.c.rpc('admin_activer_region', { code: reg.region, actif: true, raison: '' });
  verifier(!!(await journal('zone.desactiver', reg.region)), 'changement de zone journalisé');
  verifier(refuse(await MOD.c.rpc('admin_activer_region', { code: reg.region, actif: false, raison: 'modération' })), 'Modération : ne modifie pas les zones');

  // Prestations, notifications
  const { data: pr } = await service.from('prestations').insert({ prestataire_id: fiche.id, titre: `Prestation test ${t0}`, mecanique: 'demande', forme: 'journee', regle_prix: 'devis', actif: true }).select('id').single();
  verifier(!(await OPS.c.rpc('admin_activer_prestation', { prestation: pr.id, actif: false, raison: 'Service interdit (test)' })).error, 'désactivation d’une prestation');
  const prInv = await anonyme.from('prestations').select('id').eq('id', pr.id);
  verifier(!prInv.error && prInv.data.length === 0, 'prestation désactivée : invisible des visiteurs');
  verifier(!(await OPS.c.rpc('admin_notifications', {})).error && refuse(await FIN.c.rpc('admin_notifications', {})), 'notifications : Opérations oui, Finance non');
  verifier(!(await SA.c.rpc('admin_envois_push', {})).error && !!(await X.c.from('envois_push').select('*')).error === true || ((await X.c.from('envois_push').select('*')).data ?? []).length === 0, 'journal des envois push : lecture directe impossible');

  // ════════════ Lot 3 : litiges, paramètres, données, sessions, sécurité, exports ════════════
  // Litiges (réservation terminée rt, entre X et P)
  const { data: enAttente } = await service.from('reservations').insert({ client_id: X.id, prestataire_id: fiche.id, date_evenement: bientot, statut: 'en_attente' }).select('id').single();
  verifier((await X.c.rpc('ouvrir_litige', { reservation: enAttente.id, motif: 'retard', description: 'Toujours en attente de réponse' })).error?.hint === 'reservation_non_eligible', 'litige : impossible sur une demande en attente');
  verifier((await FIN.c.rpc('ouvrir_litige', { reservation: rt.id, motif: 'qualite', description: 'Je ne suis pas partie' })).error?.hint === 'introuvable', 'litige : impossible pour un tiers');
  const lit = await X.c.rpc('ouvrir_litige', { reservation: rt.id, motif: 'qualite', description: 'Travail bâclé, finitions absentes' });
  verifier(!lit.error && !!lit.data, 'le client ouvre un litige');
  verifier((await X.c.rpc('ouvrir_litige', { reservation: rt.id, motif: 'qualite', description: 'Deuxième tentative identique' })).error?.hint === 'deja_ouvert', 'un seul litige ouvert par réservation');
  verifier(((await P.c.rpc('mes_litiges')).data ?? []).some((l) => l.id === lit.data), 'le prestataire voit le litige ouvert contre lui');
  const { data: notifP } = await service.from('notifications').select('id').eq('destinataire_id', P.id).eq('type', 'litige');
  verifier((notifP ?? []).length >= 1, 'le prestataire est notifié');
  verifier((await FIN.c.rpc('mon_litige', { litige: lit.data })).error?.hint === 'introuvable', 'un tiers ne lit pas le litige');
  verifier(refuse(await FIN.c.rpc('admin_litige', { litige: lit.data })), 'Finance : pas d’accès aux litiges');
  verifier(!(await P.c.rpc('repondre_litige', { litige: lit.data, contenu: 'Les finitions étaient prévues au devis' })).error, 'le prestataire répond');
  // Pièce jointe : parties et équipe seulement
  const cheminPiece = `${lit.data}/${t0}.png`;
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  verifier(!(await X.c.storage.from('litiges').upload(cheminPiece, new Blob([png], { type: 'image/png' }))).error, 'une partie dépose une pièce');
  verifier(!!(await FIN.c.storage.from('litiges').upload(`${lit.data}/intrus.png`, new Blob([png], { type: 'image/png' }))).error, 'un tiers ne dépose rien dans le litige');
  verifier(!(await X.c.rpc('repondre_litige', { litige: lit.data, contenu: 'Photo des finitions', piece: cheminPiece })).error, 'la pièce est jointe au message');
  verifier((await X.c.rpc('repondre_litige', { litige: lit.data, contenu: 'Pièce détournée', piece: `${crypto.randomUUID()}/x.png` })).error?.hint === 'piece_invalide', 'pièce d’un autre dossier refusée');
  verifier(!!(await FIN.c.storage.from('litiges').createSignedUrl(cheminPiece, 60)).error, 'Finance : aucun accès aux pièces du litige');
  verifier(!(await P.c.storage.from('litiges').createSignedUrl(cheminPiece, 60)).error, 'l’autre partie accède à la pièce');
  verifier(!(await SA.c.storage.from('litiges').createSignedUrl(cheminPiece, 60)).error, 'l’équipe (disputes.read) accède à la pièce');
  // Équipe : note interne, message, décision
  verifier(!(await SA.c.rpc('admin_ecrire_litige', { litige: lit.data, contenu: 'Vérifier le devis initial', interne: true })).error, 'note interne');
  verifier(!(await SA.c.rpc('admin_ecrire_litige', { litige: lit.data, contenu: 'Merci de nous transmettre le devis', interne: false })).error, 'message de l’équipe');
  const vueClient = (await X.c.rpc('mon_litige', { litige: lit.data })).data;
  verifier(!JSON.stringify(vueClient).includes('Vérifier le devis initial') && JSON.stringify(vueClient).includes('Merci de nous transmettre'), 'les parties ne voient pas les notes internes');
  verifier((await SA.c.rpc('admin_decider_litige', { litige: lit.data, statut: 'resolu' })).error?.hint === 'raison_requise', 'résolution sans décision refusée');
  verifier(!(await SA.c.rpc('admin_decider_litige', { litige: lit.data, statut: 'resolu', decision: 'Remise partielle accordée', remboursement_propose: 15000 })).error, 'litige résolu avec remboursement proposé');
  const jLit = await journal('litige.resolu', lit.data);
  verifier(jLit?.apres?.remboursement_propose === 15000 && jLit.raison === 'Remise partielle accordée', 'décision et montant journalisés');
  verifier((await P.c.rpc('repondre_litige', { litige: lit.data, contenu: 'Encore un mot' })).error?.hint === 'litige_clos', 'litige clos : plus de réponse');
  verifier(!!(await X.c.from('litiges').select('*')).error || ((await X.c.from('litiges').select('*')).data ?? []).length === 0, 'litiges : pas de lecture directe');

  // Paramètres : effet réel sur la règle
  verifier(refuse(await FIN.c.rpc('admin_modifier_parametre', { cle: 'reservation.delai_reponse_heures', valeur: 24, raison: 'finance' })), 'Finance : ne modifie pas les paramètres');
  verifier((await SA.c.rpc('admin_modifier_parametre', { cle: 'reservation.delai_reponse_heures', valeur: 500, raison: 'trop long' })).error?.hint === 'hors_limites', 'paramètre hors limites refusé');
  verifier(!(await SA.c.rpc('admin_modifier_parametre', { cle: 'reservation.delai_reponse_heures', valeur: 24, raison: 'Essai délai court' })).error, 'Super Admin règle le délai de réponse à 24 h');
  const { data: dem, error: eDem } = await X.c.from('reservations').insert({ client_id: X.id, prestataire_id: fiche.id, date_evenement: new Date(Date.now() + 25 * 864e5).toISOString().slice(0, 10) }).select('reponse_attendue_avant').single();
  verifier(!eDem, `un client peut toujours créer une demande${eDem ? ' — ' + eDem.message : ''}`);
  const heures = dem ? (new Date(dem.reponse_attendue_avant).getTime() - Date.now()) / 3.6e6 : 0;
  verifier(heures > 23 && heures < 25, `le nouveau délai s’applique aux demandes (${heures.toFixed(1)} h)`);
  await SA.c.rpc('admin_modifier_parametre', { cle: 'reservation.delai_reponse_heures', valeur: 48, raison: 'Retour à 48 h' });
  verifier(!!(await journal('parametre.modifier', 'reservation.delai_reponse_heures')), 'modification de paramètre journalisée');

  // Données personnelles
  const dd = await SA.c.rpc('admin_creer_demande_donnees', { email: X.email, type: 'acces', details: 'Reçue par e-mail' });
  verifier(!dd.error, 'demande d’accès consignée');
  verifier((await SA.c.rpc('admin_exporter_donnees', { demande: dd.data })).error?.hint === 'export_non_autorise', 'export impossible tant que la demande n’est pas prise en charge');
  await SA.c.rpc('admin_traiter_demande_donnees', { demande: dd.data, statut: 'en_cours' });
  const exp = await SA.c.rpc('admin_exporter_donnees', { demande: dd.data });
  verifier(!exp.error && exp.data?.compte?.email === X.email && Array.isArray(exp.data?.reservations), 'export des données de la personne');
  verifier(!!(await journal('donnees.exporter', dd.data)), 'export des données journalisé');
  verifier(refuse(await MOD.c.rpc('admin_demandes_donnees', {})), 'Modération : pas d’accès aux demandes sur les données');
  verifier((await SA.c.rpc('admin_traiter_demande_donnees', { demande: dd.data, statut: 'traitee' })).error?.hint === 'raison_requise', 'traitement sans réponse refusé');
  verifier(!(await SA.c.rpc('admin_traiter_demande_donnees', { demande: dd.data, statut: 'traitee', reponse: 'Export envoyé par e-mail' })).error, 'demande traitée');

  // Sessions
  const sess = (await SA.c.rpc('admin_sessions', { personne: X.id })).data ?? [];
  verifier(sess.length >= 1 && !JSON.stringify(sess).match(/token|refresh/i), 'sessions listées, sans aucun jeton');
  verifier(refuse(await FIN.c.rpc('admin_sessions', { personne: X.id })), 'Finance : pas d’accès aux sessions');
  const { data: avantRev } = await X.c.auth.getSession();
  const rev = await SA.c.rpc('admin_revoquer_sessions', { personne: X.id, raison: 'Appareil perdu (test)' });
  verifier(!rev.error && rev.data >= 1, `sessions révoquées (${rev.data})`);
  const rafraichi = await client().auth.refreshSession({ refresh_token: avantRev.session.refresh_token });
  verifier(!!rafraichi.error, 'session révoquée : le jeton de rafraîchissement ne sert plus');
  verifier(!!(await journal('sessions.revoquer', X.id)), 'révocation journalisée');
  // X se reconnecte pour la suite
  await X.c.auth.signInWithPassword({ email: X.email, password: X.motDePasse });

  // Sécurité, statistiques, exports
  verifier(!(await SA.c.rpc('admin_securite', { du: '2026-01-01', au: '2026-12-31' })).error && refuse(await FIN.c.rpc('admin_securite', { du: '2026-01-01', au: '2026-12-31' })), 'sécurité : Super Admin oui, Finance non');
  verifier(!(await FIN.c.rpc('admin_statistiques', { du: '2026-01-01', au: '2026-12-31' })).error && refuse(await MOD.c.rpc('admin_statistiques', { du: '2026-01-01', au: '2026-12-31' })), 'statistiques : Finance oui, Modération non');
  const ex = await FIN.c.rpc('admin_exporter', { type: 'reservations' });
  verifier(!ex.error && Array.isArray(ex.data), 'Finance exporte les réservations');
  verifier(!!(await journal('export.reservations', 'reservations')), 'export journalisé');
  verifier(refuse(await FIN.c.rpc('admin_exporter', { type: 'utilisateurs' })), 'Finance : pas d’export des utilisateurs');
  verifier(refuse(await MOD.c.rpc('admin_exporter', { type: 'reservations' })), 'Modération : aucun export');

  // ════════════ Langue des textes écrits par le serveur ════════════
  const L = await compte('anglais');
  verifier(refuse(await anonyme.rpc('definir_langue', { langue: 'en' })), 'langue : un visiteur ne règle rien');
  verifier(!!(await L.c.rpc('definir_langue', { langue: 'de' })).error, 'langue : valeur inconnue refusée');
  verifier(!(await L.c.rpc('definir_langue', { langue: 'en' })).error, 'langue : le compte choisit l’anglais');
  verifier(((await L.c.from('langues_profils').select('*')).data ?? []).length === 0, 'langue : aucune lecture directe');
  const { data: delaiParam } = await service.from('parametres').select('valeur').eq('cle', 'reservation.delai_reponse_heures').single();
  const jourL = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10);
  const { data: rl, error: eL } = await service.from('reservations').insert({
    client_id: L.id, prestataire_id: fiche.id, date_evenement: jourL, statut: 'en_attente',
    type_creneau: 'horaire', heure_debut: '14:00', duree_heures: 1.5,
  }).select('id').single();
  if (eL) throw eL;
  const notif = async (personne, reservation) =>
    (await service.from('notifications').select('titre, corps').eq('destinataire_id', personne).eq('reservation_id', reservation).order('created_at', { ascending: false }).limit(1)).data?.[0];
  const pourP = await notif(P.id, rl.id);
  verifier(pourP?.titre === 'Nouvelle demande' && /14h00 – 15h30 \(1,5 h\)/.test(pourP.corps)
    && pourP.corps.endsWith(`Vous avez ${delaiParam.valeur} h pour répondre.`), 'prestataire resté en français : texte et délai réglé');
  await service.from('reservations').update({ statut: 'confirmee' }).eq('id', rl.id);
  const pourL = await notif(L.id, rl.id);
  verifier(pourL?.titre === 'Booking confirmed' && /confirmed: [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} · 14:00 – 15:30 \(1\.5 h\)\.$/.test(pourL.corps),
    `client en anglais : « ${pourL?.titre} — ${pourL?.corps} »`);
  verifier(!(await P.c.rpc('ouvrir_litige', { reservation: rl.id, motif: 'autre', description: 'Litige de test pour la langue' })).error
    && (await notif(L.id, rl.id))?.titre === 'Dispute opened', 'litige : l’autre partie est prévenue dans sa langue');
  // Demande restée sans réponse : le client dans sa langue, l'équipe qui gère les réservations.
  const jourS = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
  const { data: rs, error: eS } = await service.from('reservations').insert({ client_id: L.id, prestataire_id: fiche.id, date_evenement: jourS, statut: 'en_attente' }).select('id').single();
  if (eS) throw eS;
  await service.from('reservations').update({ reponse_attendue_avant: new Date(Date.now() - 36e5).toISOString() }).eq('id', rs.id);
  verifier(!(await service.rpc('signaler_demandes_sans_reponse')).error, 'relance des demandes sans réponse');
  const relanceL = await notif(L.id, rs.id);
  verifier(relanceL?.titre === 'No reply yet' && relanceL.corps.includes(`within ${delaiParam.valeur} h`), 'sans réponse : le client prévenu en anglais');
  verifier((await notif(SA.id, rs.id))?.titre === 'Demande sans réponse', 'sans réponse : l’équipe des réservations prévenue');
  verifier(!(await notif(FIN.id, rs.id)), 'sans réponse : Finance non concernée');

  // Créneau du jour déjà passé : refusé ; le même demain : possible (ouvert toute la journée).
  await service.from('disponibilites_hebdo').insert([1, 2, 3, 4, 5, 6, 7].map((j) => ({ prestataire_id: fiche.id, jour_semaine: j, heure_debut: '00:00', heure_fin: '23:59' })));
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const lendemain = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const creneau = async (jour) => (await anonyme.rpc('creneau_disponible', { presta: fiche.id, type_creneau: 'horaire', date_debut: jour, heure_debut: '00:00', duree_heures: 1, date_fin: null })).data;
  verifier((await creneau(aujourdhui)) === false, 'créneau du jour déjà passé : refusé');
  verifier((await creneau(lendemain)) === true, 'même heure le lendemain : possible');
  await service.from('disponibilites_hebdo').delete().eq('prestataire_id', fiche.id);

  // Lectures publiques : sans erreur pour un visiteur
  for (const [table, colonnes] of [['avis_publics', 'id'], ['avis', 'id'], ['regions', 'code'], ['categories', 'id'], ['prestataires', 'id'], ['prestations', 'id']]) {
    const r = await anonyme.from(table).select(colonnes).limit(1);
    verifier(!r.error, `visiteur : lecture de ${table} sans erreur${r.error ? ' — ' + r.error.message : ''}`);
  }

  // ── Un compte qui a agi peut être supprimé ; le journal reste intact ──
  const avantSuppr = await service.from('journal_admin').select('id', { count: 'exact', head: true }).eq('acteur_id', OPS.id);
  const suppr = await service.auth.admin.deleteUser(OPS.id);
  verifier(!suppr.error, `suppression d’un compte ayant agi : possible${suppr.error ? ' — ' + suppr.error.message : ''}`);
  const apresSuppr = await service.from('journal_admin').select('id', { count: 'exact', head: true }).eq('acteur_id', OPS.id);
  verifier((avantSuppr.count ?? 0) > 0 && apresSuppr.count === avantSuppr.count, 'ses entrées du journal sont conservées, auteur compris');
} finally {
  await service.from('signalements').delete().in('auteur_id', crees);
  await service.from('signalements').delete().in('cible_profil_id', crees);
  await service.from('litiges').delete().in('ouvert_par', crees);
  await service.from('demandes_donnees').delete().in('profil_id', crees);
  {
    const { data: pieces } = await service.storage.from('litiges').list();
    for (const dossier of pieces ?? []) {
      const { data: f } = await service.storage.from('litiges').list(dossier.name);
      if (f?.length) await service.storage.from('litiges').remove(f.map((x) => `${dossier.name}/${x.name}`));
    }
  }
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
