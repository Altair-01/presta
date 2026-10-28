// Report bilatéral d'une réservation (lot P1-3, D5, 28/10/2026) : règles d'affichage et messages
// partagés par le site et l'appli. Le serveur décide (proposer_report, repondre_report) ; ces
// fonctions ne font que ne pas proposer ce qu'il refuserait.

export type PropositionReport = {
  id: string;
  reservation_id: string;
  auteur_id: string | null;
  propose_par: 'client' | 'prestataire';
  portee: 'occurrence' | 'suivantes';
  ancienne_date: string;
  ancienne_heure: string | null;
  nouvelle_date: string;
  nouvelle_heure: string | null;
  message: string | null;
  tardif: boolean;
  statut: 'proposee' | 'acceptee' | 'refusee' | 'retiree' | 'expiree';
  valable_jusqu_au: string;
};

type ReservationReportable = {
  statut: string;
  urgence?: boolean | null;
  hors_calendrier?: boolean | null;
  etat_prestation?: string | null;
  date_evenement: string;
  heure_debut: string | null;
};

/** Le créneau n'a pas commencé et la réservation peut encore bouger (heure de Dakar = UTC). */
export function reportPossible(r: ReservationReportable, maintenant: Date = new Date()): boolean {
  if (!['en_attente', 'confirmee'].includes(r.statut) || r.urgence || r.hors_calendrier) return false;
  if (r.etat_prestation && r.etat_prestation !== 'a_venir') return false;
  const debut = new Date(`${r.date_evenement}T${(r.heure_debut ?? '00:00:00').slice(0, 8).padEnd(8, ':00')}Z`);
  return debut.getTime() > maintenant.getTime();
}

/** « 14:30 », « 9:05 » : une heure valide, rendue au format du serveur (« 14:30:00 »). */
export function heureSaisie(texte: string): string | null {
  const m = texte.trim().match(/^([01]?\d|2[0-3])[:h]([0-5]\d)$/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}:00` : null;
}

const MESSAGES: Record<string, string> = {
  report_en_cours: 'Une proposition de report est déjà en cours.',
  reports_epuises: 'Le nombre de reports possibles pour cette réservation est atteint.',
  report_trop_tard: 'Le créneau a commencé : il ne se reporte plus.',
  report_impossible: 'Cette réservation ne se reporte pas.',
  litige_actif: 'Un litige est en cours : l’équipe Presta Konnect l’examine.',
  heure_requise: 'Indiquez l’heure du nouveau créneau.',
  date_invalide: 'Choisissez une date à venir.',
  meme_creneau: 'C’est déjà le créneau prévu.',
  report_clos: 'Cette proposition a déjà reçu une réponse.',
  report_expire: 'Cette proposition a expiré.',
  creneau_indisponible: 'Ce nouveau créneau n’est plus disponible chez le prestataire.',
  bloque: 'Vous ne pouvez plus écrire dans cette conversation.',
  // Deux actions sur la même réservation au même instant : rien n'a été enregistré (28/10/2026).
  reessayer: 'L’autre partie agit sur cette réservation en ce moment. Réessayez dans un instant.',
};

/** Message lisible (français, à passer à t()) d'un refus du serveur. */
export function messageReport(hint: string | null | undefined): string {
  return (hint && MESSAGES[hint]) || 'Action non enregistrée. Vérifiez votre connexion, puis réessayez.';
}
