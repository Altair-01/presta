// Règles d'affichage des réservations et des disponibilités, partagées par le site et l'appli
// (audit fonctionnel du 27/10/2026, docs/product). Fonctions pures : elles ne décident rien que le
// serveur ne revérifie.

/** État d'un jour tel qu'on l'affiche : « libre » seulement si les horaires sont publiés. */
export type EtatAffiche = 'libre' | 'a_confirmer' | 'pris' | 'ferme' | 'passe';

/**
 * Un jour « libre » chez un prestataire qui n'a publié aucun horaire pour ce jour n'est qu'une
 * disponibilité supposée : « À confirmer ». `horaires_publies` absent (réponse d'avant le
 * 27/10/2026) : on garde l'état du serveur.
 */
export function etatAffiche(j: { etat: string | null; horaires_publies?: boolean | null }): EtatAffiche | null {
  if (j.etat === null) return null;
  if (j.etat === 'libre') return j.horaires_publies === false ? 'a_confirmer' : 'libre';
  return j.etat === 'pris' || j.etat === 'ferme' ? j.etat : 'passe';
}

/** Un jour qu'on peut choisir pour une demande : libre ou à confirmer. */
export function jourChoisissable(etat: EtatAffiche | null): boolean {
  return etat === 'libre' || etat === 'a_confirmer';
}

type CreneauDemande = {
  statut: string;
  date_evenement: string;
  type_creneau: string;
  heure_debut: string | null;
  hors_calendrier?: boolean | null;
};

/**
 * Demande encore en attente dont le créneau a commencé : le serveur refuse de la confirmer
 * (`creneau_disponible`, heure de Dakar = UTC). Elle reste en attente (règle : ni annulée ni
 * relancée automatiquement) ; on n'en propose plus la confirmation. Une demande hors calendrier
 * (date de livraison) n'est pas concernée : le serveur ne la revérifie pas.
 */
export function demandeDepassee(r: CreneauDemande, maintenant: Date = new Date()): boolean {
  if (r.statut !== 'en_attente' || r.hors_calendrier) return false;
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  if (r.date_evenement < aujourdhui) return true;
  if (r.date_evenement > aujourdhui || r.type_creneau !== 'horaire' || !r.heure_debut) return false;
  const [h, m] = r.heure_debut.split(':').map(Number);
  return h * 60 + m <= maintenant.getUTCHours() * 60 + maintenant.getUTCMinutes();
}

/**
 * Pourquoi le serveur refuse de confirmer un créneau (`detail` de l'erreur `creneau_indisponible`,
 * depuis le 27/10/2026). Absent : réponse d'un serveur plus ancien, on dit « pris ».
 */
export type RefusCreneau = 'date_passee' | 'ferme' | 'pris';
export function refusCreneau(detail: string | null | undefined): RefusCreneau {
  return detail === 'date_passee' || detail === 'ferme' ? detail : 'pris';
}
