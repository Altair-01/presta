import { useCallback, useEffect, useState } from 'react';
import type { Reservation } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { dateCourte } from './format';
import { locale, t } from './langue';

export type ReservationListee = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
  categorie: string | null;
  /** Avis déjà déposé sur cette réservation, s'il existe. */
  avis: { note: number } | null;
};

const SELECTION =
  '*, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!reservations_client_id_fkey(nom_complet), avis(note)';

type Brut = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
  client: { nom_complet: string | null } | null;
  // Relation un à un (reservation_id est unique) : PostgREST renvoie un objet.
  avis: { note: number } | null;
};

function aplatir(r: Brut): ReservationListee {
  const { prestataire, avis, ...reste } = r;
  return {
    ...reste,
    avis: avis ?? null,
    prestataire: prestataire
      ? { nom_entreprise: prestataire.nom_entreprise, profil_id: prestataire.profil_id }
      : null,
    categorie: prestataire?.categories?.label ? t(prestataire.categories.label) : null,
  };
}

const PAGE = 50;

/**
 * Réservations visibles par l'utilisateur : celles qu'il a demandées comme
 * client, et celles qu'il a reçues comme prestataire. Lues par pages de 50,
 * de la date la plus lointaine à la plus ancienne ; `plusAnciennes` ajoute la
 * page suivante.
 */
export function useMesReservations() {
  const { session } = useSession();
  const [reservations, setReservations] = useState<ReservationListee[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [toutCharge, setToutCharge] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const page = useCallback(async (apres: ReservationListee | null) => {
    const { data, error } = await supabase
      .rpc('mes_reservations', {
        limite: PAGE,
        ...(apres ? { avant_date: apres.date_evenement, avant_id: apres.id } : {}),
      })
      .select(SELECTION);
    if (error) return null;
    return ((data ?? []) as unknown as Brut[]).map(aplatir);
  }, []);

  const charger = useCallback(() => {
    if (!session) {
      setReservations([]);
      return;
    }
    setErreur(false);
    page(null).then((liste) => {
      if (!liste) return setErreur(true);
      setReservations(liste);
      setToutCharge(liste.length < PAGE);
    });
  }, [session, page]);

  const plusAnciennes = useCallback(async () => {
    if (!reservations?.length || toutCharge || enCours) return;
    setEnCours(true);
    const suite = await page(reservations[reservations.length - 1]);
    setEnCours(false);
    if (!suite) return;
    setReservations((courantes) => {
      const deja = new Set((courantes ?? []).map((r) => r.id));
      return [...(courantes ?? []), ...suite.filter((r) => !deja.has(r.id))];
    });
    setToutCharge(suite.length < PAGE);
  }, [reservations, toutCharge, enCours, page]);

  useEffect(charger, [charger]);

  return { reservations, erreur, recharger: charger, plusAnciennes, toutCharge };
}

/** « sam. 3 oct. · 14h00 – 17h00 (3 h) » — même libellé que côté serveur. */
export function resumeCreneau(
  r: Pick<Reservation, 'type_creneau' | 'date_evenement' | 'heure_debut' | 'duree_heures' | 'date_fin'>,
): string {
  if (r.type_creneau === 'horaire' && r.heure_debut && r.duree_heures) {
    const debut = Number(r.heure_debut.slice(0, 2)) * 60 + Number(r.heure_debut.slice(3, 5));
    const fin = debut + Number(r.duree_heures) * 60;
    const h = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
    const duree = Number(r.duree_heures).toLocaleString(locale());
    return `${dateCourte(r.date_evenement)} · ${h(debut)} – ${h(fin)} (${duree} h)`;
  }
  if (r.type_creneau === 'periode' && r.date_fin) {
    return t('du {debut} au {fin}', { debut: dateCourte(r.date_evenement), fin: dateCourte(r.date_fin) });
  }
  return t('{date} · journée entière', { date: dateCourte(r.date_evenement) });
}

export async function chargerReservation(id: string): Promise<ReservationListee | null> {
  const { data } = await supabase.from('reservations').select(SELECTION).eq('id', id).single();
  return data ? aplatir(data as unknown as Brut) : null;
}

/** Des réservations désignées, pour les cartes de demande de la messagerie. */
export async function chargerReservations(ids: string[]): Promise<ReservationListee[]> {
  if (!ids.length) return [];
  const { data } = await supabase.from('reservations').select(SELECTION).in('id', ids);
  return ((data ?? []) as unknown as Brut[]).map(aplatir);
}

/** Les réservations rangées dans une conversation, de la plus récente à la plus ancienne. */
export async function chargerReservationsDe(conversationId: string): Promise<ReservationListee[]> {
  const { data } = await supabase
    .from('reservations')
    .select(SELECTION)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Brut[]).map(aplatir);
}

/**
 * Réponse du prestataire à une demande. Le serveur revérifie le créneau à la
 * confirmation : une seule réservation peut occuper un créneau donné.
 * Renvoie un message d'erreur lisible, ou null si tout s'est bien passé.
 */
export async function repondreDemande(
  id: string,
  statut: 'confirmee' | 'refusee',
): Promise<string | null> {
  const { error } = await supabase.from('reservations').update({ statut }).eq('id', id);
  if (!error) return null;
  if (error.hint === 'creneau_indisponible') {
    return t('Ce créneau vient d’être confirmé pour une autre réservation.');
  }
  return t('Réponse non enregistrée. Vérifiez votre connexion, puis réessayez.');
}

/** Le prestataire clôt la prestation ; le client est alors invité à laisser un avis. */
export async function marquerTerminee(id: string): Promise<string | null> {
  const { error } = await supabase.from('reservations').update({ statut: 'terminee' }).eq('id', id);
  if (!error) return null;
  if (error.hint === 'pas_encore_commencee') return t('La prestation n’a pas encore eu lieu.');
  return t('Non enregistré. Vérifiez votre connexion, puis réessayez.');
}

/** Vrai si l'utilisateur est le prestataire de cette réservation. */
export function estLePrestataire(r: ReservationListee, uid?: string): boolean {
  return !!uid && r.prestataire?.profil_id === uid;
}

/** Ce qu'a envoyé le client, tel qu'il l'a envoyé : réservation directe, demande, devis ou urgence. */
export function natureDemande(r: ReservationListee): string {
  if (r.urgence) return t('Demande urgente');
  if (r.prestation_mecanique === 'instantanee') return t('Réservation');
  if (r.prestation_mecanique === 'devis') return t('Demande de devis');
  return t('Demande de réservation');
}

export type FrequenceSerie = 'hebdo' | 'bimensuel' | 'mensuel';

export const LIBELLES_FREQUENCE: Record<FrequenceSerie, string> = {
  hebdo: t('Chaque semaine'),
  bimensuel: t('Toutes les deux semaines'),
  mensuel: t('Chaque mois'),
};

/** « chaque semaine, 4 fois » — même libellé que côté serveur. */
export function libelleSerie(frequence: string | null, occurrences: number | null): string | null {
  if (!frequence || !occurrences) return null;
  const libelle = LIBELLES_FREQUENCE[frequence as FrequenceSerie];
  return libelle ? t('{frequence}, {n} fois', { frequence: libelle.toLowerCase(), n: occurrences }) : null;
}

/** Le moment demandé, en une ligne : une urgence ou une livraison n'ont pas de créneau. */
export function momentDemande(r: ReservationListee): string {
  if (r.urgence) return t('Dès que possible');
  if (r.hors_calendrier) return t('À livrer pour le {date}', { date: dateCourte(r.date_evenement) });
  return resumeCreneau(r);
}
