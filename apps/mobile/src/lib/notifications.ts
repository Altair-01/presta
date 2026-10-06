import { useCallback, useEffect, useState } from 'react';
import type { Notification } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { useNomCanal } from './canal';
import { memoireParCompte } from './memoire';

async function lireNotifications(): Promise<Notification[] | null> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  return error ? null : ((data ?? []) as Notification[]);
}

const memoireNotifications = memoireParCompte<Notification[]>();

/** Charge les notifications dès la connexion : l'écran s'ouvre ensuite rempli. */
export function prechargerNotifications(compte: string) {
  void lireNotifications().then((liste) => liste && memoireNotifications.garder(compte, liste));
}

export function useNotifications() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [notifications, setNotifications] = useState<Notification[] | null>(() => memoireNotifications.lire(uid));
  const nomCanal = useNomCanal('notifications');

  const charger = useCallback(() => {
    if (!uid) {
      setNotifications([]);
      return;
    }
    lireNotifications().then((liste) => {
      // Hors ligne : on garde ce qu'on avait, sinon une liste vide.
      if (!liste) return setNotifications((courantes) => courantes ?? []);
      memoireNotifications.garder(uid, liste);
      setNotifications(liste);
    });
  }, [uid]);

  // Changement de compte : on repart de ce qu'on sait de ce compte-là.
  useEffect(() => {
    setNotifications(memoireNotifications.lire(uid));
  }, [uid]);

  useEffect(() => {
    charger();
    if (!uid) return;
    const canal = supabase
      .channel(nomCanal)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `destinataire_id=eq.${uid}` },
        charger,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [uid, charger, nomCanal]);

  const nonLues = notifications?.filter((n) => n.lue_le === null).length ?? 0;

  // Lues tout de suite à l'écran (et sur la cloche) ; le serveur suit, et
  // le temps réel recharge la liste.
  const lire = useCallback(
    async (ids: string[] | null) => {
      if (!uid) return;
      const maintenant = new Date().toISOString();
      setNotifications(
        (liste) => liste?.map((n) => (n.lue_le === null && (!ids || ids.includes(n.id)) ? { ...n, lue_le: maintenant } : n)) ?? liste,
      );
      const requete = supabase.from('notifications').update({ lue_le: maintenant }).is('lue_le', null);
      await (ids ? requete.in('id', ids) : requete);
    },
    [uid],
  );

  /** La notification touchée est lue ; les autres gardent leur pastille. */
  const marquerLue = useCallback((id: string) => lire([id]), [lire]);
  const toutMarquerLu = useCallback(() => lire(null), [lire]);

  return { notifications, nonLues, marquerLue, toutMarquerLu, recharger: charger };
}
