import { useCallback, useEffect, useState } from 'react';
import type { Notification } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { useNomCanal } from './canal';

export function useNotifications() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const nomCanal = useNomCanal('notifications');

  const charger = useCallback(() => {
    if (!uid) {
      setNotifications([]);
      return;
    }
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setNotifications((data ?? []) as Notification[]));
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

  const toutMarquerLu = useCallback(async () => {
    if (!uid) return;
    await supabase
      .from('notifications')
      .update({ lue_le: new Date().toISOString() })
      .is('lue_le', null);
    charger();
  }, [uid, charger]);

  return { notifications, nonLues, toutMarquerLu };
}
