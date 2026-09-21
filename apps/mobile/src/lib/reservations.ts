import { useCallback, useEffect, useState } from 'react';
import type { Reservation } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

export type ReservationListee = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
  categorie: string | null;
};

const SELECTION =
  '*, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!reservations_client_id_fkey(nom_complet)';

type Brut = Reservation & {
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
  client: { nom_complet: string | null } | null;
};

function aplatir(r: Brut): ReservationListee {
  const { prestataire, ...reste } = r;
  return {
    ...reste,
    prestataire: prestataire
      ? { nom_entreprise: prestataire.nom_entreprise, profil_id: prestataire.profil_id }
      : null,
    categorie: prestataire?.categories?.label ?? null,
  };
}

/**
 * Réservations visibles par l'utilisateur : celles qu'il a demandées comme
 * client, et celles qu'il a reçues comme prestataire (les policies RLS font
 * le tri).
 */
export function useMesReservations() {
  const { session } = useSession();
  const [reservations, setReservations] = useState<ReservationListee[] | null>(null);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(() => {
    if (!session) {
      setReservations([]);
      return;
    }
    setErreur(false);
    supabase
      .from('reservations')
      .select(SELECTION)
      .order('date_evenement', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErreur(true);
        else setReservations(((data ?? []) as unknown as Brut[]).map(aplatir));
      });
  }, [session]);

  useEffect(charger, [charger]);

  return { reservations, erreur, recharger: charger };
}

export async function chargerReservation(id: string): Promise<ReservationListee | null> {
  const { data } = await supabase.from('reservations').select(SELECTION).eq('id', id).single();
  return data ? aplatir(data as unknown as Brut) : null;
}
