'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { Notification } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { Connecte } from '@/components/Connecte';
import { texteNotification } from '@presta/i18n/src/noyau';
import { useLangue, useOutils } from '@/components/Langue';

type Categorie = 'messages' | 'demandes' | 'reservations' | 'litiges' | 'emails_reservations';
type Preferences = Record<Categorie, boolean>;
/** Sans réglage enregistré, tout est reçu. */
const PAR_DEFAUT: Preferences = { messages: true, demandes: true, reservations: true, litiges: true, emails_reservations: true };

/**
 * Ce qui part sur le téléphone, dans l'application : les mêmes réglages que
 * dans l'app, le serveur s'y tient à l'envoi. Tout reste consultable ici.
 */
function ReglagesTelephone({ moi }: { moi: User }) {
  const { t } = useOutils();
  const supabase = supabaseNavigateur();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [prestataire, setPrestataire] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from('preferences_notifications').select('messages, demandes, reservations, litiges, emails_reservations').eq('profil_id', moi.id).maybeSingle(),
      supabase.from('profils').select('role').eq('id', moi.id).maybeSingle(),
    ]).then(([p, r]) => {
      setPreferences(p.data ?? PAR_DEFAUT);
      setPrestataire(r.data?.role === 'prestataire');
    });
  }, [supabase, moi.id]);

  async function changer(cle: Categorie, valeur: boolean) {
    if (!preferences) return;
    const avant = preferences;
    const apres = { ...preferences, [cle]: valeur };
    setPreferences(apres);
    setErreur(null);
    const { error } = await supabase.from('preferences_notifications').upsert({ profil_id: moi.id, ...apres }, { onConflict: 'profil_id' });
    if (error) {
      setPreferences(avant);
      setErreur(t('Réglage non enregistré. Vérifiez votre connexion, puis réessayez.'));
    }
  }

  const categories: { cle: Categorie; titre: string; detail: string }[] = [
    { cle: 'messages', titre: t('Messages'), detail: t('Un nouveau message dans une conversation.') },
    ...(prestataire ? [{ cle: 'demandes' as const, titre: t('Demandes reçues'), detail: t('Une nouvelle demande de client, à traiter dans les délais.') }] : []),
    { cle: 'reservations', titre: t('Réservations'), detail: t('Confirmation, refus, annulation, rappel la veille, fin de prestation.') },
    { cle: 'litiges', titre: t('Litiges'), detail: t('Les échanges et les décisions de l’équipe.') },
  ];

  return (
    <details className="carte question">
      <summary>{t('Ce que je reçois sur mon téléphone et par e-mail')}</summary>
      <p className="secondaire petit">
        {t('Notifications de l’application Presta Konnect. Tout reste consultable ici, même ce que vous ne recevez pas sur le téléphone.')}
      </p>
      {preferences
        ? categories.map(({ cle, titre, detail }) => (
            <label key={cle} className="ligne entre" style={{ cursor: 'pointer', flexWrap: 'nowrap' }}>
              <span>
                <strong style={{ display: 'block' }}>{titre}</strong>
                <span className="tertiaire petit">{detail}</span>
              </span>
              <input type="checkbox" aria-label={titre} checked={preferences[cle]} onChange={(e) => changer(cle, e.target.checked)} style={{ width: 22, height: 22, flex: 'none' }} />
            </label>
          ))
        : null}
      {preferences ? (
        <label className="ligne entre" style={{ cursor: 'pointer', flexWrap: 'nowrap' }}>
          <span>
            <strong style={{ display: 'block' }}>{t('E-mails de réservation')}</strong>
            <span className="tertiaire petit">
              {t('Demande reçue, réservation confirmée, rappel la veille. Les e-mails de sécurité du compte partent toujours.')}
            </span>
          </span>
          <input
            type="checkbox"
            aria-label={t('E-mails de réservation')}
            checked={preferences.emails_reservations}
            onChange={(e) => changer('emails_reservations', e.target.checked)}
            style={{ width: 22, height: 22, flex: 'none' }}
          />
        </label>
      ) : null}
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
    </details>
  );
}

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const langue = useLangue();
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [echec, setEchec] = useState(false);
  const supabase = supabaseNavigateur();
  const charger = useCallback(() => {
    setEchec(false);
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (error) return setEchec(true);
        setNotifications((data ?? []) as Notification[]);
      });
  }, [supabase]);
  useEffect(charger, [charger]);

  // Une notification est lue quand on la clique : les autres gardent leur
  // pastille (retour du 06/10/2026 — ouvrir la page lisait tout, et la
  // pastille des autres disparaissait au retour).
  function lire(ids: string[]) {
    if (!ids.length) return;
    const maintenant = new Date().toISOString();
    setNotifications((liste) => liste?.map((n) => (ids.includes(n.id) && !n.lue_le ? { ...n, lue_le: maintenant } : n)) ?? liste);
    // Une requête Supabase ne part qu'une fois attendue : `then` l'envoie.
    supabase
      .from('notifications')
      .update({ lue_le: maintenant })
      .in('id', ids)
      .is('lue_le', null)
      .then(() => undefined);
  }
  const nonLues = (notifications ?? []).filter((n) => !n.lue_le).map((n) => n.id);

  return (
    <div className="page etroite">
      <h1>{t('Notifications')}</h1>
      <ReglagesTelephone moi={moi} />
      {echec ? (
        <ErreurChargement onReessayer={charger} />
      ) : notifications === null ? null : notifications.length === 0 ? (
        <div className="vide">
          <h2>{t('Rien de nouveau')}</h2>
          <p>{t('Confirmations, refus et relances de vos réservations apparaîtront ici.')}</p>
        </div>
      ) : (
        <div className="pile">
          {nonLues.length ? (
            <button type="button" className="bouton discret" style={{ alignSelf: 'flex-end' }} onClick={() => lire(nonLues)}>
              {t('Tout marquer comme lu')}
            </button>
          ) : null}
          {notifications.map((n) => {
            const cible = n.type === 'litige' ? '/litiges' : !n.reservation_id ? null : n.type === 'prestation_terminee' ? `/avis/${n.reservation_id}` : `/reservations`;
            const nouvelle = !n.lue_le;
            // Le texte de la langue de la page, quelle que soit celle de l'envoi.
            const texte = texteNotification(langue, n);
            const contenu = (
              <>
                <span className="plein">
                  <strong style={{ display: 'block' }}>
                    {nouvelle ? <span className="point-nouveau" aria-hidden="true" /> : null}
                    {nouvelle ? <span className="visuellement-cache">{t('Nouveau. ')}</span> : null}
                    {texte.titre}
                  </strong>
                  <span className="secondaire petit">{texte.corps}</span>
                </span>
                <span className="tertiaire chiffres">{o.dateHeure(n.created_at)}</span>
              </>
            );
            return cible ? (
              <Link key={n.id} href={cible} className="rangee" onClick={() => lire([n.id])}>
                {contenu}
              </Link>
            ) : (
              // Sans page où mener, la cliquer suffit à la lire.
              <button key={n.id} type="button" className="rangee" onClick={() => lire([n.id])}>
                {contenu}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Notifications() {
  return <Connecte>{(moi) => <Liste moi={moi} />}</Connecte>;
}
