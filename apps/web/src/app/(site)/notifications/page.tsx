'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { Notification } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';

function Liste() {
  const o = useOutils();
  const { t } = o;
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const supabase = supabaseNavigateur();
  const charger = useCallback(() => {
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setNotifications((data ?? []) as Notification[]));
  }, [supabase]);
  useEffect(charger, [charger]);

  async function toutLire() {
    await supabase.from('notifications').update({ lue_le: new Date().toISOString() }).is('lue_le', null);
    charger();
  }

  return (
    <div className="page etroite">
      <div className="ligne entre">
        <h1>{t('Notifications')}</h1>
        {notifications?.some((n) => !n.lue_le) ? (
          <button className="bouton discret" onClick={toutLire}>
            {t('Tout marquer comme lu')}
          </button>
        ) : null}
      </div>
      {notifications === null ? null : notifications.length === 0 ? (
        <div className="vide">
          <h2>{t('Rien de nouveau')}</h2>
          <p>{t('Confirmations, refus et relances de vos réservations apparaîtront ici.')}</p>
        </div>
      ) : (
        <div className="pile">
          {notifications.map((n) => {
            const cible = !n.reservation_id ? null : n.type === 'prestation_terminee' ? `/avis/${n.reservation_id}` : `/reservations`;
            const contenu = (
              <>
                <span className="plein">
                  <strong style={{ display: 'block' }}>
                    {!n.lue_le ? <span className="visuellement-cache">{t('Nouveau. ')}</span> : null}
                    {t(n.titre)}
                  </strong>
                  <span className="secondaire petit">{n.corps}</span>
                </span>
                <span className="tertiaire chiffres">{o.dateHeure(n.created_at)}</span>
              </>
            );
            return cible ? (
              <Link key={n.id} href={cible} className="rangee" style={{ opacity: n.lue_le ? 0.7 : 1 }}>
                {contenu}
              </Link>
            ) : (
              <div key={n.id} className="rangee" style={{ opacity: n.lue_le ? 0.7 : 1 }}>
                {contenu}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Notifications() {
  return <Connecte>{() => <Liste />}</Connecte>;
}
