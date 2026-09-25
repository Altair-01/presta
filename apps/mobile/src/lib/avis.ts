import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { t } from './langue';

export type AvisPublic = {
  id: string;
  note: number;
  commentaire: string | null;
  created_at: string;
  prenom: string;
  initiales: string;
};

export type Notes = { nb_avis: number; note_moyenne: number | null };

/** Avis d'un prestataire, du plus récent au plus ancien, avec la moyenne. */
export function useAvis(prestataireId: string) {
  const [avis, setAvis] = useState<AvisPublic[] | null>(null);

  const charger = useCallback(() => {
    supabase
      .from('avis_publics')
      .select('id, note, commentaire, created_at, prenom, initiales')
      .eq('prestataire_id', prestataireId)
      .order('created_at', { ascending: false })
      .then(({ data }) => setAvis((data ?? []) as AvisPublic[]));
  }, [prestataireId]);

  useEffect(charger, [charger]);

  const notes: Notes | null = avis
    ? {
        nb_avis: avis.length,
        note_moyenne: avis.length
          ? Math.round((avis.reduce((t, a) => t + a.note, 0) / avis.length) * 10) / 10
          : null,
      }
    : null;

  return { avis, notes, recharger: charger };
}

/** Avis déjà déposé par le client connecté sur cette réservation. */
export function useMonAvis(reservationId: string) {
  const { session } = useSession();
  const [avis, setAvis] = useState<{ note: number; commentaire: string | null } | null | undefined>(
    undefined,
  );

  useEffect(() => {
    if (!session) {
      setAvis(null);
      return;
    }
    supabase
      .from('avis')
      .select('note, commentaire')
      .eq('reservation_id', reservationId)
      .maybeSingle()
      .then(({ data }) => setAvis(data));
  }, [reservationId, session]);

  return avis;
}

/**
 * Dépôt de l'avis. Le serveur vérifie que la prestation est terminée et que
 * l'auteur est bien le client de la réservation ; un seul avis par réservation.
 */
export async function deposerAvis(params: {
  reservationId: string;
  prestataireId: string;
  clientId: string;
  note: number;
  commentaire?: string;
}): Promise<string | null> {
  const { error } = await supabase.from('avis').insert({
    reservation_id: params.reservationId,
    prestataire_id: params.prestataireId,
    client_id: params.clientId,
    note: params.note,
    commentaire: params.commentaire?.trim() || null,
  });
  if (!error) return null;
  if (error.code === '23505') return t('Vous avez déjà laissé un avis pour cette prestation.');
  return t('Avis non enregistré. Vérifiez votre connexion, puis réessayez.');
}
