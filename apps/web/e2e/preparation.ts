import { baseLocale, ecrire, service, type Donnees } from './local';
import { createClient } from '@supabase/supabase-js';
import { facteurEquipe } from './totp';
import { numeroTest } from './numero-test';

/**
 * Données jetables : un Super Admin, un Admin, un membre « Opérations », un client et un
 * prestataire au dossier soumis ; une demande créée par le client lui-même
 * (règles d'accès comprises).
 */
export default async function preparation() {
  const s = service();
  const b = baseLocale();
  const suffixe = String(Date.now());
  const comptes = {} as Donnees['comptes'];
  for (const [cle, role] of [['super', 'client'], ['admin', 'client'], ['ops', 'client'], ['client', 'client'], ['presta', 'prestataire'], ['presta2', 'prestataire']] as const) {
    const email = `e2e-${cle}-${suffixe}@audit.test`;
    const motDePasse = `E2e-${crypto.randomUUID()}A1`;
    const { data, error } = await s.auth.admin.createUser({
      email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: `E2E ${cle} ${suffixe}`, role },
    });
    if (error) throw error;
    comptes[cle] = { id: data.user.id, email, motDePasse };
  }
  await s.from('admin_membres').insert([
    { profil_id: comptes.super.id, role_cle: 'super_admin' },
    { profil_id: comptes.admin.id, role_cle: 'admin' },
    { profil_id: comptes.ops.id, role_cle: 'operations' },
  ]);
  // Second facteur de l'équipe (ANO-010) : chaque membre a son facteur TOTP ;
  // seConnecter() saisit le code à l'entrée de l'administration.
  for (const cle of ['super', 'admin', 'ops'] as const) {
    const c = createClient(b.url, b.anon, { auth: { persistSession: false } });
    await c.auth.signInWithPassword({ email: comptes[cle].email, password: comptes[cle].motDePasse });
    comptes[cle].totp = await facteurEquipe(c);
  }

  const { data: cat } = await s.from('categories').select('id').not('parent_id', 'is', null).not('slug', 'like', 'autre-%').order('sort_order').limit(1).single();
  const nomFiche = `Atelier E2E ${suffixe}`;
  const { data: fiche, error: eF } = await s
    .from('prestataires').insert({ profil_id: comptes.presta.id, category_id: cat!.id, nom_entreprise: nomFiche, ville: 'Dakar', verifie: true })
    .select('id').single();
  if (eF) throw eF;
  const chemin = `${fiche!.id}/identite_recto-${suffixe}.png`;
  // Une vraie petite image (PNG 1×1) pour l'aperçu de la pièce.
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  await s.storage.from('verifications').upload(chemin, new Blob([png], { type: 'image/png' }));
  await s.from('pieces_verification').insert({ prestataire_id: fiche!.id, type: 'identite_recto', chemin });

  // La demande part du client, avec ses droits (fiche vérifiée à ce moment-là).
  const clientConnecte = createClient(b.url, b.anon, { auth: { persistSession: false } });
  await clientConnecte.auth.signInWithPassword({ email: comptes.client.email, password: comptes.client.motDePasse });
  const date = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const { data: resa, error: eR } = await clientConnecte
    .from('reservations').insert({ client_id: comptes.client.id, prestataire_id: fiche!.id, date_evenement: date, message: 'Demande E2E' })
    .select('id').single();
  if (eR) throw eR;

  // Puis le dossier du prestataire est soumis à nouveau : fiche retirée, à examiner.
  await s.from('prestataires').update({ verifie: false, verifie_at: null }).eq('id', fiche!.id);
  await s.from('verifications').upsert({ prestataire_id: fiche!.id, statut: 'soumise', soumise_le: new Date().toISOString() });

  // Une seconde fiche, vérifiée, que le client signalera.
  const nomFiche2 = `Studio E2E ${suffixe}`;
  const { data: fiche2, error: eF2 } = await s
    .from('prestataires').insert({ profil_id: comptes.presta2.id, category_id: cat!.id, nom_entreprise: nomFiche2, ville: 'Thiès', verifie: true })
    .select('id').single();
  if (eF2) throw eF2;

  // Une demande du client chez la seconde fiche, pour le scénario de litige.
  const { data: resa2, error: eR2 } = await clientConnecte
    .from('reservations').insert({ client_id: comptes.client.id, prestataire_id: fiche2!.id, date_evenement: date, message: 'Demande E2E (litige)' })
    .select('id').single();
  if (eR2) throw eR2;

  // Une prestation tirée d'un modèle de métier (questions, choix, option), ouverte toute la semaine.
  const { data: modele } = await s.from('categories').select('label, gabarit').eq('key', 'coiffeuse').single();
  const g = modele!.gabarit as { champs: unknown[]; options: { libelle: string; prix_fcfa: number }[]; duree_minutes: number };
  const { data: prestation, error: eP } = await s
    .from('prestations')
    .insert({
      prestataire_id: fiche2!.id, titre: modele!.label, mecanique: 'instantanee', forme: 'creneau', regle_prix: 'fixe',
      prix_fcfa: 15000, duree_minutes: g.duree_minutes, champs: g.champs, actif: true,
    } as never)
    .select('id').single();
  if (eP) throw eP;
  await s.from('prestation_options').insert(g.options.map((o) => ({ prestation_id: prestation!.id, libelle: o.libelle, prix_fcfa: o.prix_fcfa })) as never);
  await s.from('disponibilites_hebdo').insert([1, 2, 3, 4, 5, 6, 7].map((j) => ({ prestataire_id: fiche2!.id, jour_semaine: j, heure_debut: '08:00', heure_fin: '20:00' })));

  ecrire({ suffixe, comptes, fiche: fiche!.id, nomFiche, fiche2: fiche2!.id, nomFiche2, reservation: resa!.id, reservationLitige: resa2!.id, prestationModele: prestation!.id });
}
