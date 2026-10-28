import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { refusCreneau, teteDeSerie } from '@presta/schemas';
import type { Reservation } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { dateCourte } from './format';
import { fcfa, heureLue, locale, t, tc } from './langue';
import { memoireParCompte } from './memoire';

export type ReservationListee = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
  categorie: string | null;
  /** Avis déjà déposé sur cette réservation, s'il existe. */
  avis: { note: number } | null;
};

const SELECTION =
  '*, tete_de_serie, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!reservations_client_id_fkey(nom_complet), avis(note)';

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

async function pageReservations(apres: ReservationListee | null): Promise<ReservationListee[] | null> {
  const { data, error } = await supabase
    .rpc('mes_reservations', {
      limite: PAGE,
      ...(apres ? { avant_date: apres.date_evenement, avant_id: apres.id } : {}),
    })
    .select(SELECTION);
  if (error) return null;
  return ((data ?? []) as unknown as Brut[]).map(aplatir);
}

const memoireReservations = memoireParCompte<ReservationListee[]>();

/** Charge la première page dès la connexion : l'onglet s'ouvre ensuite rempli. */
export function prechargerReservations(compte: string) {
  void pageReservations(null).then((liste) => liste && memoireReservations.garder(compte, liste));
}

/**
 * Réservations visibles par l'utilisateur : celles qu'il a demandées comme
 * client, et celles qu'il a reçues comme prestataire. Lues par pages de 50,
 * de la date la plus lointaine à la plus ancienne ; `plusAnciennes` ajoute la
 * page suivante.
 */
export function useMesReservations() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [reservations, setReservations] = useState<ReservationListee[] | null>(() => memoireReservations.lire(uid));
  const [erreur, setErreur] = useState(false);
  const [toutCharge, setToutCharge] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(() => {
    if (!uid) {
      setReservations([]);
      return;
    }
    setErreur(false);
    pageReservations(null).then((liste) => {
      if (!liste) return setErreur(true);
      memoireReservations.garder(uid, liste);
      setReservations(liste);
      setToutCharge(liste.length < PAGE);
    });
  }, [uid]);

  const plusAnciennes = useCallback(async () => {
    if (!reservations?.length || toutCharge || enCours) return;
    setEnCours(true);
    const suite = await pageReservations(reservations[reservations.length - 1]);
    setEnCours(false);
    if (!suite) return;
    setReservations((courantes) => {
      const deja = new Set((courantes ?? []).map((r) => r.id));
      const liste = [...(courantes ?? []), ...suite.filter((r) => !deja.has(r.id))];
      if (uid) memoireReservations.garder(uid, liste);
      return liste;
    });
    setToutCharge(suite.length < PAGE);
  }, [reservations, toutCharge, enCours, uid]);

  // Changement de compte : on repart de ce qu'on sait de ce compte-là.
  useEffect(() => {
    setReservations(memoireReservations.lire(uid));
  }, [uid]);

  useEffect(charger, [charger]);

  return { reservations, erreur, recharger: charger, plusAnciennes, toutCharge };
}

/** « sam. 3 oct. · 14h00 – 17h00 (3 h) », « Sat 3 Oct · 14:00 – 17:00 (3 h) ». */
export function resumeCreneau(
  r: Pick<Reservation, 'type_creneau' | 'date_evenement' | 'heure_debut' | 'duree_heures' | 'date_fin'>,
): string {
  if (r.type_creneau === 'horaire' && r.heure_debut && r.duree_heures) {
    const debut = Number(r.heure_debut.slice(0, 2)) * 60 + Number(r.heure_debut.slice(3, 5));
    const fin = debut + Number(r.duree_heures) * 60;
    const duree = Number(r.duree_heures).toLocaleString(locale());
    return `${dateCourte(r.date_evenement)} · ${heureLue(debut)} – ${heureLue(fin)} (${duree} h)`;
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
  if (error.hint === 'creneau_indisponible') return messageCreneauRefuse(error.details);
  // PK-18 : une date d'une série qui n'est pas sa tête (liste rechargée entre-temps).
  if (error.hint === 'pas_tete_de_serie') return t('Répondez d’abord à la première date encore en attente de cette série.');
  return t('Réponse non enregistrée. Vérifiez votre connexion, puis réessayez.');
}

/**
 * Créneau refusé à la confirmation (par le prestataire, ou par l'acceptation d'un devis) : le
 * serveur dit pourquoi dans `details` depuis le 27/10/2026 (date passée, hors des horaires, pris).
 */
export function messageCreneauRefuse(details: string | null | undefined, pourLeClient = false): string {
  const motif = refusCreneau(details);
  if (motif === 'date_passee') return t('La date de cette demande est passée : elle ne peut plus être confirmée.');
  if (motif === 'ferme') {
    return pourLeClient
      ? t('Cette date n’est plus ouverte chez le prestataire. Écrivez-lui pour en convenir d’une autre.')
      : t('Cette date est fermée dans vos disponibilités : rouvrez-la pour confirmer, ou proposez une autre date.');
  }
  return pourLeClient
    ? t('Ce créneau vient d’être pris. Écrivez au prestataire.')
    : t('Ce créneau vient d’être confirmé pour une autre réservation.');
}

/**
 * Le client retire sa demande tant qu'elle attend une réponse ; le prestataire
 * en est prévenu. Une série s'annule avec sa première date. Renvoie un
 * message d'erreur lisible, ou null.
 */
export async function annulerDemande(id: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('reservations')
    .update({ statut: 'annulee' })
    .eq('id', id)
    .eq('statut', 'en_attente')
    .select('id');
  if (error) return t('Demande non annulée. Vérifiez votre connexion, puis réessayez.');
  // Rien n'a bougé : le prestataire a répondu entre-temps.
  if (!data?.length) return t('Le prestataire a déjà répondu : cette demande ne s’annule plus ici.');
  return null;
}

/** Confirmation avant d'annuler une demande ; `true` si la personne confirme. */
export function confirmerAnnulation(r: Pick<Reservation, 'serie_occurrences'>): Promise<boolean> {
  return new Promise((resoudre) =>
    Alert.alert(
      t('Annuler cette demande ?'),
      r.serie_occurrences
        ? t('Toutes les dates de la série seront annulées. Le prestataire en sera prévenu.')
        : t('Le prestataire en sera prévenu.'),
      [
        { text: t('Garder'), style: 'cancel', onPress: () => resoudre(false) },
        { text: t('Annuler la demande'), style: 'destructive', onPress: () => resoudre(true) },
      ],
      { cancelable: true, onDismiss: () => resoudre(false) },
    ),
  );
}

/** Le client peut encore retirer cette demande (une série se décide sur sa première date). */
/** `toutes` : les réservations de l'écran, pour reconnaître la tête d'une série (D2). */
export function annulableParLeClient(r: ReservationListee, uid?: string, toutes?: readonly ReservationListee[]): boolean {
  return !!uid && r.client_id === uid && r.statut === 'en_attente' && (toutes ? teteDeSerie(r, toutes) : (r.serie_rang ?? 1) === 1);
}

// ─── Clôture (docs/cloture/analyse.md) ───────────────────────────────────────
// Le prestataire déclare la prestation terminée ; le client la confirme, ou
// signale un problème (litige). Sans réponse avant l'échéance, le serveur la
// confirme. Les états viennent du serveur : l'appli ne fait que demander.

/** Le jour venu, le prestataire peut déclarer la prestation terminée. */
export function aDeclarer(r: ReservationListee, uid?: string): boolean {
  return (
    estLePrestataire(r, uid) &&
    r.statut === 'confirmee' &&
    r.etat_prestation === 'a_venir' &&
    r.date_evenement.slice(0, 10) <= new Date().toISOString().slice(0, 10)
  );
}

/** Le client a une prestation déclarée terminée à confirmer. */
export function aConfirmer(r: ReservationListee, uid?: string): boolean {
  return !!uid && r.client_id === uid && r.etat_prestation === 'declaree_terminee';
}

/** « mer. 9 oct. à 14h00 » : l'échéance donnée au client (heure de Dakar, celle de l'UTC). */
export function echeanceLue(horodatage: string): string {
  const d = new Date(horodatage);
  return t('{date} à {heure}', { date: dateCourte(d.toISOString()), heure: heureLue(d.getUTCHours() * 60 + d.getUTCMinutes()) });
}

/** Confirmation avant de déclarer ; `true` si le prestataire confirme. */
export function confirmerDeclaration(): Promise<boolean> {
  return new Promise((resoudre) =>
    Alert.alert(
      t('Déclarer la prestation terminée ?'),
      t('En déclarant la prestation terminée, vous confirmez que les services prévus ont été exécutés conformément à la commande. Le client pourra la confirmer ou signaler un problème.'),
      [
        { text: t('Annuler'), style: 'cancel', onPress: () => resoudre(false) },
        { text: t('Déclarer'), onPress: () => resoudre(true) },
      ],
      { cancelable: true, onDismiss: () => resoudre(false) },
    ),
  );
}

/** Le prestataire déclare la prestation terminée. Rejouée, la demande ne change rien. */
export async function declarerTerminee(id: string): Promise<string | null> {
  const { error } = await supabase.rpc('declarer_prestation_terminee', { reservation: id });
  if (!error) return null;
  if (error.hint === 'pas_encore_commencee') return t('La prestation n’a pas encore eu lieu.');
  return t('Non enregistré. Vérifiez votre connexion, puis réessayez.');
}

/** Récapitulatif et engagement, avant que le client confirme ; `true` s'il confirme. */
export function confirmerConfirmation(r: ReservationListee): Promise<boolean> {
  const recap = [
    r.prestataire?.nom_entreprise,
    r.prestation_titre ? tc(r.prestation_titre) : null,
    resumeCreneau(r),
    r.lieu,
    r.prix_convenu_fcfa !== null ? t('prix convenu : {fcfa}', { fcfa: fcfa(r.prix_convenu_fcfa) }) : null,
  ]
    .filter(Boolean)
    .join('\n');
  return new Promise((resoudre) =>
    Alert.alert(
      t('Confirmer la prestation ?'),
      `${recap}\n\n${t('En confirmant, vous reconnaissez que la prestation indiquée a été réalisée conformément aux éléments affichés et que cette action sera enregistrée dans l’historique de la réservation.')}`,
      [
        { text: t('Annuler'), style: 'cancel', onPress: () => resoudre(false) },
        { text: t('Confirmer'), onPress: () => resoudre(true) },
      ],
      { cancelable: true, onDismiss: () => resoudre(false) },
    ),
  );
}

/** Le client confirme : l'avis s'ouvre et la réservation se clôture. Rejouée, la demande ne change rien. */
export async function confirmerPrestation(id: string): Promise<string | null> {
  const { error } = await supabase.rpc('valider_prestation', { reservation: id });
  if (!error) return null;
  if (error.hint === 'litige_actif' || error.hint === 'contestee') {
    return t('Un litige est en cours : l’équipe Presta Konnect l’examine.');
  }
  return t('Non enregistré. Vérifiez votre connexion, puis réessayez.');
}

/** Où en est la fin de la prestation, en une ligne ; null s'il n'y a rien à en dire. */
export function etatDeFin(r: ReservationListee, pourLePrestataire: boolean): string | null {
  if (r.etat_prestation === 'declaree_terminee' && r.validation_echeance) {
    return pourLePrestataire
      ? t('Déclarée terminée · le client a jusqu’au {echeance} pour confirmer', { echeance: echeanceLue(r.validation_echeance) })
      : t('Terminée selon le prestataire · à confirmer avant le {echeance}', { echeance: echeanceLue(r.validation_echeance) });
  }
  if (r.etat_prestation === 'contestee') return t('Contestée · l’équipe Presta Konnect examine le litige');
  return null;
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

/**
 * Adresse précise d'une réservation si on a le droit de la lire (D4) : le client toujours, le
 * prestataire après confirmation ou si le client l'a partagée. null sinon, ou pendant le chargement.
 */
export function useAdresse(reservationId: string, statut: string) {
  const [adresse, setAdresse] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    supabase.rpc('adresse_reservation', { reservation: reservationId }).then(({ data }) => {
      if (vivant) setAdresse((data as string | null) ?? null);
    });
    return () => {
      vivant = false;
    };
  }, [reservationId, statut]);
  return adresse;
}
