import type { ReservationListee } from './reservations';

export function estLePrestataire(r: ReservationListee, uid?: string): boolean {
  return !!uid && r.prestataire?.profil_id === uid;
}

export function aDeclarer(r: ReservationListee, uid?: string): boolean {
  return estLePrestataire(r, uid) && r.statut === 'confirmee' &&
    r.etat_prestation === 'a_venir' && r.date_evenement.slice(0, 10) <= new Date().toISOString().slice(0, 10);
}

export function aConfirmer(r: ReservationListee, uid?: string): boolean {
  return !!uid && r.client_id === uid && r.etat_prestation === 'declaree_terminee';
}
