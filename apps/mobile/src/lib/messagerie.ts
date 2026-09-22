import { useCallback, useEffect, useState } from 'react';
import type { Message } from '@presta/types';
import { nouveauMessage } from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { useNomCanal } from './canal';
import { useMesReservations, type ReservationListee } from './reservations';

export type Fil = {
  reservation: ReservationListee;
  dernier: Message | null;
  nonLus: number;
};

/** Le fil est ouvert tant que la réservation est en attente ou confirmée. */
export function filOuvert(statut: ReservationListee['statut']) {
  return statut === 'en_attente' || statut === 'confirmee';
}

/**
 * Nom de l'interlocuteur : l'entreprise pour le client, le client pour le
 * prestataire.
 */
export function interlocuteur(r: ReservationListee, uid: string | undefined) {
  const jeSuisPrestataire = r.prestataire?.profil_id === uid;
  return jeSuisPrestataire ? r.client?.nom_complet ?? 'Client' : r.prestataire?.nom_entreprise ?? 'Prestataire';
}

/** Messages non lus qui me sont adressés, tenus à jour en temps réel. */
export function useNonLus() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [nonLus, setNonLus] = useState(0);
  const nomCanal = useNomCanal('non-lus');

  useEffect(() => {
    if (!uid) {
      setNonLus(0);
      return;
    }
    const compter = () =>
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .is('lu_le', null)
        .neq('auteur_id', uid)
        .then(({ count }) => setNonLus(count ?? 0));

    compter();
    const canal = supabase
      .channel(nomCanal)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, compter)
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [uid, nomCanal]);

  return nonLus;
}

/** Liste des fils, du plus récemment actif au plus ancien. */
export function useFils() {
  const { session } = useSession();
  const uid = session?.user.id;
  const { reservations, erreur, recharger } = useMesReservations();
  const [fils, setFils] = useState<Fil[] | null>(null);
  const nomCanal = useNomCanal('fils');

  const construire = useCallback(async () => {
    if (!reservations) return;
    if (reservations.length === 0) {
      setFils([]);
      return;
    }
    const { data } = await supabase
      .from('messages')
      .select('*')
      .in(
        'reservation_id',
        reservations.map((r) => r.id),
      )
      .order('created_at', { ascending: false });

    const messages = (data ?? []) as Message[];
    const resultat = reservations.map((reservation) => {
      const duFil = messages.filter((m) => m.reservation_id === reservation.id);
      return {
        reservation,
        dernier: duFil[0] ?? null,
        nonLus: duFil.filter((m) => m.lu_le === null && m.auteur_id !== uid).length,
      };
    });
    resultat.sort((a, b) =>
      (b.dernier?.created_at ?? b.reservation.created_at).localeCompare(
        a.dernier?.created_at ?? a.reservation.created_at,
      ),
    );
    setFils(resultat);
  }, [reservations, uid]);

  useEffect(() => {
    construire();
  }, [construire]);

  useEffect(() => {
    if (!uid) return;
    const canal = supabase
      .channel(nomCanal)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => construire())
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [uid, construire, nomCanal]);

  return { fils, erreur, recharger };
}

/** Un fil : messages en temps réel, envoi, et accusé de lecture à l'ouverture. */
export function useFil(reservationId: string) {
  const { session } = useSession();
  const uid = session?.user.id;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const nomCanal = useNomCanal('fil');

  const marquerLus = useCallback(async () => {
    if (!uid) return;
    await supabase
      .from('messages')
      .update({ lu_le: new Date().toISOString() })
      .eq('reservation_id', reservationId)
      .is('lu_le', null)
      .neq('auteur_id', uid);
  }, [reservationId, uid]);

  useEffect(() => {
    supabase
      .from('messages')
      .select('*')
      .eq('reservation_id', reservationId)
      .order('created_at')
      .then(({ data }) => {
        setMessages((data ?? []) as Message[]);
        marquerLus();
      });

    const canal = supabase
      .channel(nomCanal)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `reservation_id=eq.${reservationId}` },
        (evenement) => {
          const recu = evenement.new as Message;
          setMessages((courants) => {
            const liste = courants ?? [];
            const i = liste.findIndex((m) => m.id === recu.id);
            if (i === -1) return [...liste, recu];
            const copie = [...liste];
            copie[i] = recu;
            return copie;
          });
          if (evenement.eventType === 'INSERT' && recu.auteur_id !== uid) marquerLus();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [reservationId, uid, marquerLus, nomCanal]);

  const envoyer = useCallback(
    async (contenu: string) => {
      const saisie = nouveauMessage.safeParse({ reservation_id: reservationId, contenu });
      if (!saisie.success) return saisie.error.issues[0].message;
      if (!uid) return 'Connectez-vous pour écrire';

      const { data, error } = await supabase
        .from('messages')
        .insert({ ...saisie.data, auteur_id: uid })
        .select()
        .single();
      if (error) return 'Message non envoyé. Vérifiez votre connexion.';
      // Ajout immédiat, sans attendre l'écho du temps réel (dédoublonné par id).
      setMessages((courants) =>
        courants?.some((m) => m.id === data.id) ? courants : [...(courants ?? []), data as Message],
      );
      return null;
    },
    [reservationId, uid],
  );

  return { messages, envoyer, uid };
}
