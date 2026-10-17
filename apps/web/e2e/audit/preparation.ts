import { anonyme, base, connecte, ecrire, jour, PNG, service, type CleCompte, type Compte } from './outils';
import { facteurEquipe } from '../totp';
import { numeroTest } from '../numero-test';

/**
 * Données jetables de l'audit, sur la base LOCALE : deux clients, deux
 * prestataires vérifiés, un prestataire en cours de vérification, un compte
 * suspendu, un compte à bloquer, et un membre par rôle d'équipe. Les données
 * des clients et des prestataires se croisent, pour vérifier qu'aucun ne voit
 * ce qui appartient à un autre. Adresses en @audit.test : aucun e-mail ne part.
 */
export default async function preparation() {
  base();
  const s = service();
  const suffixe = String(Date.now());

  const roles: [CleCompte, 'client' | 'prestataire'][] = [
    ['clientA', 'client'], ['clientB', 'client'], ['prestaA', 'prestataire'], ['prestaB', 'prestataire'],
    ['prestaN', 'prestataire'], ['suspendu', 'client'], ['bloque', 'client'],
    ['super', 'client'], ['admin', 'client'], ['moderation', 'client'], ['support', 'client'], ['finance', 'client'], ['operations', 'client'],
  ];
  const comptes = {} as Record<CleCompte, Compte>;
  for (const [cle, role] of roles) {
    const email = `audit-${cle.toLowerCase()}-${suffixe}@audit.test`;
    const motDePasse = `Audit-${crypto.randomUUID()}A1`;
    const { data, error } = await s.auth.admin.createUser({
      email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: `Audit ${cle} ${suffixe}`, role },
    });
    if (error) throw error;
    comptes[cle] = { id: data.user.id, email, motDePasse };
  }
  const equipe = [['super', 'super_admin'], ['admin', 'admin'], ['moderation', 'moderation'], ['support', 'support'], ['finance', 'finance'], ['operations', 'operations']] as const;
  const { error: eEq } = await s.from('admin_membres').insert(equipe.map(([cle, role]) => ({ profil_id: comptes[cle].id, role_cle: role })));
  if (eEq) throw eEq;
  for (const [cle] of equipe) {
    const c = anonyme();
    await c.auth.signInWithPassword({ email: comptes[cle].email, password: comptes[cle].motDePasse });
    comptes[cle].totp = await facteurEquipe(c);
  }

  // ─── Fiches ────────────────────────────────────────────────────────────
  const { data: cat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
  const fiche = async (cle: CleCompte, nom: string, verifie: boolean) => {
    const { data, error } = await s
      .from('prestataires')
      .insert({ profil_id: comptes[cle].id, category_id: cat!.id, nom_entreprise: nom, ville: 'Dakar', region: 'dakar', verifie, verifie_at: verifie ? new Date().toISOString() : null })
      .select('id').single();
    if (error) throw error;
    return data!.id as string;
  };
  const fiches = {
    A: await fiche('prestaA', `Audit A ${suffixe}`, true),
    B: await fiche('prestaB', `Audit B ${suffixe}`, true),
    N: await fiche('prestaN', `Audit N ${suffixe}`, false),
  };
  for (const id of [fiches.A, fiches.B]) {
    await s.from('disponibilites_hebdo').insert([1, 2, 3, 4, 5, 6, 7].map((j) => ({ prestataire_id: id, jour_semaine: j, heure_debut: '08:00', heure_fin: '20:00' })));
  }
  // Le dossier du prestataire N, soumis, avec une pièce privée.
  const verificationN = `${fiches.N}/identite_recto-${suffixe}.png`;
  const { error: eV } = await s.storage.from('verifications').upload(verificationN, new Blob([PNG], { type: 'image/png' }));
  if (eV) throw eV;
  await s.from('pieces_verification').insert({ prestataire_id: fiches.N, type: 'identite_recto', chemin: verificationN });
  await s.from('verifications').upsert({ prestataire_id: fiches.N, statut: 'soumise', soumise_le: new Date().toISOString() });

  // ─── Réservations, créées par les clients eux-mêmes ───────────────────
  const clientA = await connecte(comptes.clientA);
  const clientB = await connecte(comptes.clientB);
  const suspendu = await connecte(comptes.suspendu);
  const prestaA = await connecte(comptes.prestaA);
  const prestaB = await connecte(comptes.prestaB);
  const demande = async (c: Awaited<ReturnType<typeof connecte>>, clientId: string, ficheId: string, n: number) => {
    const { data, error } = await c.client
      .from('reservations')
      .insert({ client_id: clientId, prestataire_id: ficheId, date_evenement: jour(n), message: `Demande d'audit ${suffixe}` })
      .select('id, conversation_id').single();
    if (error) throw error;
    return data as { id: string; conversation_id: string };
  };
  const AA = await demande(clientA, comptes.clientA.id, fiches.A, 10);
  const BB = await demande(clientB, comptes.clientB.id, fiches.B, 12);
  const AB = await demande(clientA, comptes.clientA.id, fiches.B, 14);
  const SA = await demande(suspendu, comptes.suspendu.id, fiches.A, 16);

  // BB confirmée par son prestataire ; AB passée et terminée.
  const { error: eC } = await prestaB.client.from('reservations').update({ statut: 'confirmee' }).eq('id', BB.id);
  if (eC) throw eC;
  const { error: eT } = await s.from('reservations').update({ statut: 'confirmee' }).eq('id', AB.id);
  if (eT) throw eT;
  const { error: eT2 } = await s.from('reservations').update({ date_evenement: jour(-3), statut: 'terminee' }).eq('id', AB.id);
  if (eT2) throw eT2;

  // ─── Messages, pièce jointe, devis, avis, litige ──────────────────────
  const { data: m, error: eM } = await clientA.client
    .from('messages').insert({ conversation_id: AA.conversation_id, auteur_id: comptes.clientA.id, contenu: `Message privé d'audit ${suffixe}` })
    .select('id').single();
  if (eM) throw eM;
  await prestaA.client.from('messages').insert({ conversation_id: AA.conversation_id, auteur_id: comptes.prestaA.id, contenu: 'Réponse du prestataire A' });

  const pieceAA = `${AA.conversation_id}/audit-${suffixe}.png`;
  const { error: eP } = await clientA.client.storage.from('messages').upload(pieceAA, new Blob([PNG], { type: 'image/png' }));
  if (eP) throw eP;

  const { data: devis, error: eD } = await prestaA.client.rpc('proposer_devis', {
    reservation: AA.id, lignes: [{ libelle: 'Prestation', montant_fcfa: 50000 }], message: 'Devis audit', validite_jours: 7,
  });
  if (eD) throw eD;

  const { data: avis, error: eA } = await clientA.client
    .from('avis').insert({ reservation_id: AB.id, client_id: comptes.clientA.id, prestataire_id: fiches.B, note: 4, commentaire: 'Avis d’audit' })
    .select('id').single();
  if (eA) throw eA;

  const { data: litige, error: eL } = await clientA.client.rpc('ouvrir_litige', {
    reservation: AB.id, motif: 'qualite', description: 'Litige créé pour l’audit de sécurité.',
  });
  if (eL) throw eL;
  const litigeId = typeof litige === 'string' ? litige : (litige as { id: string }).id;

  // ─── Le compte suspendu, par un Super Admin, avec ses droits ──────────
  const superAdmin = await connecte(comptes.super);
  const { error: eS } = await superAdmin.client.rpc('admin_changer_statut_compte', {
    personne: comptes.suspendu.id, statut: 'suspendu', raison: 'Audit : compte suspendu',
  });
  if (eS) throw eS;

  for (const c of [clientA, clientB, suspendu, prestaA, prestaB, superAdmin]) await c.client.auth.signOut();

  ecrire({
    suffixe, comptes, fiches,
    reservations: { AA: AA.id, BB: BB.id, AB: AB.id, SA: SA.id },
    conversations: { AA: AA.conversation_id, BB: BB.conversation_id, AB: AB.conversation_id, SA: SA.conversation_id },
    messageAA: m!.id as string,
    pieces: { messageAA: pieceAA, verificationN },
    avisAB: avis!.id as string,
    litigeAB: litigeId,
    propositionAA: devis as string,
  });
}
