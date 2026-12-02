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

/**
 * Date de livraison (07/11/2026) : une livraison n'occupe pas de créneau, un jour « complet » reste
 * donc choisissable ; un jour fermé ou passé, non. Reflet de `jour_ouvert` dans
 * `reservations_verifier_creneau`, qui fait foi.
 */
export function joursDeLivraison<J extends { etat: string | null }>(jours: Record<string, J>): Record<string, J> {
  const r: Record<string, J> = {};
  for (const [cle, j] of Object.entries(jours)) r[cle] = j.etat === 'pris' ? { ...j, etat: 'libre' } : j;
  return r;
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
  date_fin?: string | null;
  hors_calendrier?: boolean | null;
};

/**
 * Demande encore en attente dont le créneau a commencé : le serveur refuse de la confirmer
 * (`creneau_disponible`, heure de Dakar = UTC). Elle reste en attente (règle : ni annulée ni
 * relancée automatiquement) ; on n'en propose plus la confirmation. Une demande hors calendrier
 * (livraison, urgence) l'est quand son dernier jour est passé : le jour même, elle se confirme
 * encore (revue du 28/10/2026, PK-15, comme le serveur).
 */
export function demandeDepassee(r: CreneauDemande, maintenant: Date = new Date()): boolean {
  if (r.statut !== 'en_attente') return false;
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  if (r.hors_calendrier) return (r.date_fin ?? r.date_evenement) < aujourdhui;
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

type DateDeSerie = { serie_id?: string | null; serie_rang?: number | null; statut: string; tete_de_serie?: boolean | null };

/**
 * Tête d'une série (D2, 28/10/2026) : la première date encore en attente — la première date, sauf si
 * elle a expiré. C'est à elle qu'on répond (ou qu'on annule), et la réponse vaut pour les suivantes.
 * Le serveur la calcule sur TOUTE la série (colonne `tete_de_serie`, demandée par les écrans) : c'est
 * elle qui fait foi — une liste paginée peut ne pas contenir la première date (revue PK-18). Sans elle
 * (réponse d'un serveur plus ancien), repli sur `toutes`, les réservations connues de l'écran.
 */
export function teteDeSerie(r: DateDeSerie, toutes: readonly DateDeSerie[]): boolean {
  if (!r.serie_id) return true;
  if (typeof r.tete_de_serie === 'boolean') return r.tete_de_serie;
  return !toutes.some((x) => x.serie_id === r.serie_id && (x.serie_rang ?? 0) < (r.serie_rang ?? 0) && x.statut === 'en_attente');
}
