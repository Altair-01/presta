import type { Reservation } from '@presta/types';
import type { Outils } from './outils';

export type ReservationListee = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
  client: { nom_complet: string | null } | null;
  avis: { note: number } | null;
};

export const SELECTION_RESERVATION =
  '*, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!reservations_client_id_fkey(nom_complet), avis(note)';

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

export function momentDemande(o: Outils, r: Reservation): string {
  if (r.urgence) return o.t('Dès que possible');
  if (r.hors_calendrier) return o.t('À livrer pour le {date}', { date: o.dateCourte(r.date_evenement) });
  return resumeCreneau(o, r);
}

export function libelleStatut(o: Outils, statut: Reservation['statut']): string {
  return (
    { en_attente: o.t('En attente'), confirmee: o.t('Confirmée'), refusee: o.t('Refusée'), annulee: o.t('Annulée'), terminee: o.t('Terminée') } as Record<string, string>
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
  return devis ? o.t('Devis : {prix}', { prix: montant(devis[1]) }) : contenu;
}
