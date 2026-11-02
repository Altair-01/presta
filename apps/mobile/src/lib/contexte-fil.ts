import { teteDeSerie } from '@presta/schemas';
import type { ReservationListee } from './reservations';
import { aConfirmer, aDeclarer, estLePrestataire } from './etat-reservation';

/** Le titre et toutes les actions globales désignent une seule réservation. */
export function contexteFil(reservations: readonly ReservationListee[], uid?: string, reservationId?: string) {
  const enCours = reservations.filter((r) => r.statut === 'en_attente' || r.statut === 'confirmee')
    .sort((a, b) => a.date_evenement.localeCompare(b.date_evenement))[0] ?? null;
  const attendReponse = (r: ReservationListee) =>
    r.statut === 'en_attente' && estLePrestataire(r, uid) && teteDeSerie(r, reservations);
  const declareeParMoi = (r: ReservationListee) => estLePrestataire(r, uid) && r.etat_prestation === 'declaree_terminee';
  // Une sélection introuvable ne doit jamais se rabattre sur les actions d'une autre date.
  const courante = reservationId !== undefined
    ? reservations.find((r) => r.id === reservationId) ?? null
    : reservations.find(attendReponse) ?? reservations.find((r) => aConfirmer(r, uid)) ??
      reservations.find((r) => aDeclarer(r, uid)) ?? reservations.find(declareeParMoi) ??
      reservations.find((r) => r.etat_prestation === 'contestee') ?? enCours ?? reservations[0] ?? null;
  return {
    courante, enCours,
    aRepondre: courante && attendReponse(courante) ? courante : null,
    aValider: courante && aConfirmer(courante, uid) ? courante : null,
    aCloturer: courante && aDeclarer(courante, uid) ? courante : null,
    declaree: courante && declareeParMoi(courante) ? courante : null,
    contestee: courante?.etat_prestation === 'contestee' ? courante : null,
  };
}
