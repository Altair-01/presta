import { refusCreneau } from '@presta/schemas';
import type { Reservation } from '@presta/types';
import type { Outils } from './outils';

export type ReservationListee = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
  client: { nom_complet: string | null } | null;
  avis: { note: number } | null;
};

export const SELECTION_RESERVATION =
  '*, tete_de_serie, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!reservations_client_id_fkey(nom_complet), avis(note)';

/** « sam. 3 oct. · 14h00 – 17h00 (3 h) », « Sat 3 Oct · 14:00 – 17:00 (3 h) » */
export function resumeCreneau(
  o: Outils,
  r: Pick<Reservation, 'type_creneau' | 'date_evenement' | 'heure_debut' | 'duree_heures' | 'date_fin'>,
): string {
  if (r.type_creneau === 'horaire' && r.heure_debut && r.duree_heures) {
    const debut = Number(r.heure_debut.slice(0, 2)) * 60 + Number(r.heure_debut.slice(3, 5));
    const fin = debut + Number(r.duree_heures) * 60;
    return `${o.dateCourte(r.date_evenement)} · ${o.heure(debut)} – ${o.heure(fin)} (${Number(r.duree_heures).toLocaleString(o.locale)} h)`;
  }
  if (r.type_creneau === 'periode' && r.date_fin) {
    return o.t('du {debut} au {fin}', { debut: o.dateCourte(r.date_evenement), fin: o.dateCourte(r.date_fin) });
  }
  return o.t('{date} · journée entière', { date: o.dateCourte(r.date_evenement) });
}

export function natureDemande(o: Outils, r: Reservation): string {
  if (r.urgence) return o.t('Demande urgente');
  if (r.prestation_mecanique === 'instantanee') return o.t('Réservation');
  if (r.prestation_mecanique === 'devis') return o.t('Demande de devis');
  return o.t('Demande de réservation');
}

export function momentDemande(o: Outils, r: Pick<Reservation, 'urgence' | 'hors_calendrier' | 'type_creneau' | 'date_evenement' | 'heure_debut' | 'duree_heures' | 'date_fin'>): string {
  if (r.urgence) return o.t('Dès que possible');
  if (r.hors_calendrier) return o.t('À livrer pour le {date}', { date: o.dateCourte(r.date_evenement) });
  return resumeCreneau(o, r);
}

export function libelleStatut(o: Outils, statut: Reservation['statut']): string {
  return (
    { en_attente: o.t('En attente'), confirmee: o.t('Confirmée'), refusee: o.t('Refusée'), annulee: o.t('Annulée'), terminee: o.t('Terminée'), expiree: o.t('Expirée') } as Record<string, string>
  )[statut] ?? statut;
}

export function libelleSerie(o: Outils, frequence: string | null, occurrences: number | null): string | null {
  if (!frequence || !occurrences) return null;
  const f = { hebdo: o.t('Chaque semaine'), bimensuel: o.t('Toutes les deux semaines'), mensuel: o.t('Chaque mois') }[frequence];
  return f ? o.t('{frequence}, {n} fois', { frequence: f.toLowerCase(), n: occurrences }) : null;
}

/**
 * Textes écrits par le serveur dans un fil (devis, réponse à un devis), en
 * français : redits dans la langue de l'interface, montant compris.
 */
export function texteMessage(o: Outils, contenu: string): string {
  const montant = (texte: string) => o.fcfa(Number(texte.replace(/\D/g, '')));
  const reponse = contenu.match(/^Devis de (.+) FCFA (accepté|refusé)\.$/);
  if (reponse) {
    return reponse[2] === 'accepté'
      ? o.t('Devis de {prix} accepté.', { prix: montant(reponse[1]) })
      : o.t('Devis de {prix} refusé.', { prix: montant(reponse[1]) });
  }
  const devis = contenu.match(/^Devis : (.+) FCFA$/);
  if (devis) return o.t('Devis : {prix}', { prix: montant(devis[1]) });
  // Coordonnées retirées par le serveur avant toute réservation confirmée (09/10/2026).
  return contenu.replaceAll('[coordonnées masquées]', o.t('[coordonnées masquées]'));
}

// ─── Clôture (docs/cloture/analyse.md) ───────────────────────────────────────
// Le prestataire déclare la prestation terminée ; le client la confirme, ou
// signale un problème (litige). Sans réponse avant l'échéance, le serveur la
// confirme. Mêmes règles que l'application ; les états viennent du serveur.

/** « mer. 9 oct. à 14h00 » : l'échéance donnée au client (heure de Dakar, celle de l'UTC). */
export function echeanceLue(o: Outils, horodatage: string): string {
  const d = new Date(horodatage);
  return o.t('{date} à {heure}', { date: o.dateCourte(d.toISOString()), heure: o.heure(d.getUTCHours() * 60 + d.getUTCMinutes()) });
}

/** Où en est la fin de la prestation, en une ligne ; null s'il n'y a rien à en dire. */
export function etatDeFin(o: Outils, r: Reservation, pourLePrestataire: boolean): string | null {
  if (r.etat_prestation === 'declaree_terminee' && r.validation_echeance) {
    return pourLePrestataire
      ? o.t('Déclarée terminée · le client a jusqu’au {echeance} pour confirmer', { echeance: echeanceLue(o, r.validation_echeance) })
      : o.t('Terminée selon le prestataire · à confirmer avant le {echeance}', { echeance: echeanceLue(o, r.validation_echeance) });
  }
  if (r.etat_prestation === 'contestee') return o.t('Contestée · l’équipe Presta Konnect examine le litige');
  return null;
}

/**
 * Créneau refusé à la confirmation (par le prestataire, ou par l'acceptation d'un devis) : le
 * serveur dit pourquoi dans `details` depuis le 27/10/2026 (date passée, hors des horaires, pris).
 */
export function messageCreneauRefuse(o: Outils, details: string | null | undefined, pourLeClient = false): string {
  const motif = refusCreneau(details);
  if (motif === 'date_passee') return o.t('La date de cette demande est passée : elle ne peut plus être confirmée.');
  if (motif === 'ferme') {
    return pourLeClient
      ? o.t('Cette date n’est plus ouverte chez le prestataire. Écrivez-lui pour en convenir d’une autre.')
      : o.t('Cette date est fermée dans vos disponibilités : rouvrez-la pour confirmer, ou proposez une autre date.');
  }
  return pourLeClient
    ? o.t('Ce créneau vient d’être pris. Écrivez au prestataire.')
    : o.t('Ce créneau vient d’être confirmé pour une autre réservation.');
}

/** Message lisible d'une déclaration ou d'une confirmation refusée par le serveur. */
export function erreurCloture(o: Outils, hint: string | undefined): string {
  if (hint === 'pas_encore_commencee') return o.t('La prestation n’a pas encore eu lieu.');
  if (hint === 'litige_actif' || hint === 'contestee') return o.t('Un litige est en cours : l’équipe Presta Konnect l’examine.');
  return o.t('Non enregistré. Vérifiez votre connexion, puis réessayez.');
}
