// Historique certifié d'une réservation (`historique_reservation`), lu par le client et le
// prestataire (lot P1-1, 28/10/2026). Libellés en français, traduits par t() dans chaque application ;
// un type inconnu (ajouté plus tard côté serveur) reste lisible.

export type EvenementHistorique = {
  rang: number;
  type: string;
  /** Horodatage du serveur (ISO). */
  le: string;
  role: 'client' | 'prestataire' | 'equipe' | 'systeme' | null;
  methode: string | null;
  /** SHA-256 de l'événement, chaîné au précédent. */
  hash: string;
  details?: { total_fcfa?: number; date?: string; ancienne_date?: string; nouvelle_date?: string; issue?: string };
};

const LIBELLES: Record<string, string> = {
  reprise: 'Historique ouvert',
  creee: 'Demande envoyée',
  confirmee: 'Réservation confirmée',
  refusee: 'Demande refusée',
  annulee: 'Réservation annulée',
  devis_envoye: 'Devis envoyé',
  devis_refuse: 'Devis refusé',
  devis_accepte: 'Devis accepté',
  prestation_declaree: 'Prestation déclarée terminée',
  prestation_validee: 'Prestation confirmée',
  prestation_contestee: 'Prestation contestée',
  litige_ouvert: 'Litige ouvert',
  litige_clos: 'Litige clos',
  cloturee: 'Réservation clôturée',
  report_propose: 'Report proposé',
  report_accepte: 'Report accepté',
  report_refuse: 'Report refusé',
  report_retire: 'Report retiré',
  report_expire: 'Report expiré',
};

/** Libellé (français, à passer à t()) d'un événement ; « Étape enregistrée » pour un type inconnu. */
export function libelleEvenement(type: string): string {
  return LIBELLES[type] ?? 'Étape enregistrée';
}

const AUTEURS: Record<string, string> = {
  client: 'par le client',
  prestataire: 'par le prestataire',
  equipe: 'par l’équipe Presta Konnect',
  systeme: 'automatiquement',
};

/** « par le client », « automatiquement »… ; rien quand le rôle n'est pas connu. */
export function auteurEvenement(role: string | null): string | null {
  return role ? AUTEURS[role] ?? null : null;
}

/** Confirmation sans réponse du client avant l'échéance : la méthode le dit. */
export function estTacite(e: Pick<EvenementHistorique, 'type' | 'methode'>): boolean {
  return e.type === 'prestation_validee' && e.methode === 'tacite';
}

/** Les 8 premiers caractères de l'empreinte, groupés par 4 : « 3f9a 01c2 ». */
export function empreinteCourte(hash: string): string {
  return `${hash.slice(0, 4)} ${hash.slice(4, 8)}`;
}
