import type { Database } from './database';

export type { Database, Json } from './database';

type Tables = Database['public']['Tables'];
type Views = Database['public']['Views'];

/** Ligne telle qu'elle est lue en base. */
export type Profil = Tables['profils']['Row'];
export type Categorie = Tables['categories']['Row'];
export type Prestataire = Tables['prestataires']['Row'];
export type Disponibilite = Tables['disponibilites']['Row'];
export type Reservation = Tables['reservations']['Row'];
export type Avis = Tables['avis']['Row'];

/** Note moyenne et nombre d'avis, calculés par la vue. */
export type PrestataireNotes = Views['prestataires_notes']['Row'];

/** Charge utile d'insertion, champs à valeur par défaut optionnels. */
export type NouveauPrestataire = Tables['prestataires']['Insert'];
export type NouvelleDisponibilite = Tables['disponibilites']['Insert'];
export type NouvelleReservation = Tables['reservations']['Insert'];
export type NouvelAvis = Tables['avis']['Insert'];

export type RoleProfil = Profil['role'];
export type StatutReservation = Reservation['statut'];
export type StatutAcompte = Reservation['acompte_statut'];

/**
 * Une catégorie sans parent est une famille de métiers ; sinon c'est un
 * métier rattaché à sa famille.
 */
export type FamilleAvecMetiers = Categorie & { metiers: Categorie[] };

/** Prestataire tel qu'affiché au catalogue, note comprise. */
export type PrestataireCatalogue = Prestataire & {
  categorie: Pick<Categorie, 'id' | 'key' | 'label'> | null;
  notes: PrestataireNotes | null;
};
