import { teteDeSerie } from '@presta/schemas';
import type { ReservationListee } from './reservations';

/** Le titre et les actions concernent la réservation choisie, jamais une autre en repli. */
export function contexteFilWeb(reservations: readonly ReservationListee[], compte: string, selection?: string) {
  const prestataire = (r: ReservationListee) => r.prestataire?.profil_id === compte;
  const attend = (r: ReservationListee) => prestataire(r) && r.statut === 'en_attente' && teteDeSerie(r, reservations);
  const valider = (r: ReservationListee) => r.client_id === compte && r.etat_prestation === 'declaree_terminee';
  const declarer = (r: ReservationListee) => prestataire(r) && r.statut === 'confirmee' && r.etat_prestation === 'a_venir' && r.date_evenement.slice(0, 10) <= new Date().toISOString().slice(0, 10);
  const parMoi = (r: ReservationListee) => prestataire(r) && r.etat_prestation === 'declaree_terminee';
  const enCours = reservations.filter((r) => r.statut === 'en_attente' || r.statut === 'confirmee').sort((a,b) => a.date_evenement.localeCompare(b.date_evenement))[0] ?? null;
  const courante = selection !== undefined ? reservations.find((r) => r.id === selection) ?? null
    : reservations.find(attend) ?? reservations.find(valider) ?? reservations.find(declarer) ?? reservations.find(parMoi)
      ?? reservations.find((r) => r.etat_prestation === 'contestee') ?? enCours ?? reservations[0] ?? null;
  return { courante, enCours,
    aRepondre: courante && attend(courante) ? courante : null,
    aValider: courante && valider(courante) ? courante : null,
    aCloturer: courante && declarer(courante) ? courante : null,
    declaree: courante && parMoi(courante) ? courante : null,
    contestee: courante?.etat_prestation === 'contestee' ? courante : null,
  };
}
