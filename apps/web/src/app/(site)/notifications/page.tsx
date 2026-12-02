'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { destinationNotification, type NotificationLiee } from '@/lib/destination-notification';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { Connecte } from '@/components/Connecte';
import { texteNotification } from '@presta/i18n/src/noyau';
import { useLangue, useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { useActivite } from '@/components/ContexteActivite';
import { useToast } from '@/components/Toasts';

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
  const [echec, setEchec] = useState(false);
  const [chargement, setChargement] = useState(0);
  const [enregistrement, setEnregistrement] = useState(false);
  const vivant = useRef(true);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    vivant.current = true;
    setEchec(false);
    void (async () => {
      try {
        const [p, r] = await Promise.all([
          supabase.from('preferences_notifications').select('messages, demandes, reservations, litiges, emails_reservations').eq('profil_id', moi.id).maybeSingle(),
          supabase.from('profils').select('role').eq('id', moi.id).maybeSingle(),
        ]);
        if (!actif) return;
        if (p.error || r.error) return setEchec(true);
        setPreferences(p.data ?? PAR_DEFAUT);
        setPrestataire(r.data?.role === 'prestataire');
      } catch { if (actif) setEchec(true); }
    })();
    return () => { actif = false; vivant.current = false; };
  }, [supabase, moi.id, chargement]);

  async function changer(cle: Categorie, valeur: boolean) {
    if (!preferences || enregistrement) return;
    const apres = { ...preferences, [cle]: valeur };
    setEnregistrement(true);
    setErreur(null);
    try {
      const { error } = await supabase.from('preferences_notifications').upsert({ profil_id: moi.id, ...apres }, { onConflict: 'profil_id' });
      if (!vivant.current) return;
      if (error) setErreur(t('Réglage non enregistré. Vérifiez votre connexion, puis réessayez.'));
      else setPreferences(apres);
    } catch {
      if (vivant.current) setErreur(t('Réglage non enregistré. Vérifiez votre connexion, puis réessayez.'));
    } finally { if (vivant.current) setEnregistrement(false); }
  }

  const categories: { cle: Categorie; titre: string; detail: string }[] = [
    { cle: 'messages', titre: t('Messages'), detail: t('Un nouveau message dans une conversation.') },
    ...(prestataire ? [{ cle: 'demandes' as const, titre: t('Demandes reçues'), detail: t('Une nouvelle demande de client, à traiter dans les délais.') }] : []),
    { cle: 'reservations', titre: t('Réservations'), detail: t('Confirmation, refus, annulation, rappel la veille, fin de prestation.') },
    { cle: 'litiges', titre: t('Litiges'), detail: t('Les échanges et les décisions de l’équipe.') },
  ];

  return (
    <details id="preferences-notifications" className="carte question">
      <summary>{t('Ce que je reçois sur mon téléphone et par e-mail')}</summary>
      <p className="secondaire petit">
        {t('Notifications de l’application Presta Konnect. Tout reste consultable ici, même ce que vous ne recevez pas sur le téléphone.')}
      </p>
      {echec ? <ErreurChargement onReessayer={() => setChargement((n) => n + 1)} /> : preferences === null ? <Chargement enLigne /> : null}
      {preferences
        ? categories.map(({ cle, titre, detail }) => (
            <label key={cle} className="ligne entre" style={{ cursor: 'pointer', flexWrap: 'nowrap' }}>
              <span>
                <strong style={{ display: 'block' }}>{titre}</strong>
                <span className="tertiaire petit">{detail}</span>
              </span>
              <input type="checkbox" disabled={enregistrement} aria-label={titre} checked={preferences[cle]} onChange={(e) => changer(cle, e.target.checked)} style={{ width: 22, height: 22, flex: 'none' }} />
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
            disabled={enregistrement}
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
  const [notifications, setNotifications] = useState<NotificationLiee[] | null>(null);
  const [echec, setEchec] = useState(false);
  const [lectureEnCours, setLectureEnCours] = useState(false);
  const vivant = useRef(true);
  const requete = useRef(0);
  const { recharger: rechargerCompteurs } = useActivite();
  const toast = useToast();
  const supabase = supabaseNavigateur();
  const charger = useCallback(async () => {
    const numero = ++requete.current;
    setEchec(false);
    try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*, reservation:reservations!notifications_reservation_id_fkey(conversation_id)')
      .eq('destinataire_id', moi.id)
      .order('created_at', { ascending: false })
      .limit(100);
    if (requete.current !== numero) return;
    if (error) return setEchec(true);
    const liste = (data ?? []) as unknown as NotificationLiee[];
    let erreurLitiges = false;
    if (liste.some((n) => n.type === 'litige' && n.reservation)) {
      // Les tables des litiges sont privées : seule l'API des parties y donne accès.
      try {
      const { data: dossiers, error: erreurDossiers } = await supabase.rpc('mes_litiges');
      if (requete.current !== numero) return;
      erreurLitiges = !!erreurDossiers;
      if (!erreurDossiers) {
        const visibles = (dossiers ?? []) as { id: string; reservation_id: string; cree_le: string }[];
        for (const n of liste) if (n.type === 'litige' && n.reservation) {
          n.reservation.litiges = visibles.filter((l) => l.reservation_id === n.reservation_id)
            .map((l) => ({ id: l.id, created_at: l.cree_le }));
        }
      }
      } catch { erreurLitiges = true; }
    }
    if (requete.current !== numero) return;
    setEchec(erreurLitiges);
    setNotifications(liste);
    } catch { if (requete.current === numero) setEchec(true); }
  }, [supabase, moi.id]);
  useEffect(() => {
    vivant.current = true;
    void charger();
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const rafraichir = () => { clearTimeout(minuterie); minuterie = setTimeout(() => { void charger(); }, 250); };
    const canal = supabase.channel(`notifications-page-${moi.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `destinataire_id=eq.${moi.id}` }, rafraichir)
      .subscribe((statut) => { if (statut === 'SUBSCRIBED') rafraichir(); });
    const retour = () => { if (document.visibilityState === 'visible') rafraichir(); };
    window.addEventListener('focus', retour);
    document.addEventListener('visibilitychange', retour);
    return () => {
      vivant.current = false;
      requete.current += 1;
      clearTimeout(minuterie);
      supabase.removeChannel(canal);
      window.removeEventListener('focus', retour);
      document.removeEventListener('visibilitychange', retour);
    };
  }, [charger, supabase, moi.id]);

  // Une notification est lue quand on la clique : les autres gardent leur
  // pastille (retour du 06/10/2026 — ouvrir la page lisait tout, et la
  // pastille des autres disparaissait au retour).
  async function lire(ids: string[]) {
    if (!ids.length) return;
    const maintenant = new Date().toISOString();
    setLectureEnCours(true);
    let echecLecture = false;
    try {
    const { error } = await supabase
      .from('notifications')
      .update({ lue_le: maintenant })
      .eq('destinataire_id', moi.id)
      .in('id', ids)
      .is('lue_le', null);
    echecLecture = !!error;
    } catch { echecLecture = true; }
    if (vivant.current) setLectureEnCours(false);
    if (echecLecture) {
      toast(t('Lecture non enregistrée. Réessayez.'), 'erreur');
      return;
    }
    rechargerCompteurs();
    if (!vivant.current) return;
    setNotifications((liste) => liste?.map((n) => (ids.includes(n.id) && !n.lue_le ? { ...n, lue_le: maintenant } : n)) ?? liste);
    void charger();
  }
  const nonLues = (notifications ?? []).filter((n) => !n.lue_le).map((n) => n.id);

  return (
    <div className="page etroite">
      <div className="ligne entre">
        <h1>{t('Notifications')}</h1>
        <a href="#preferences-notifications" className="bouton vide petit">{t('Réglages')}</a>
      </div>
      {echec ? <ErreurChargement onReessayer={charger} /> : null}
      {notifications === null ? (echec ? null : <Chargement enLigne />) : notifications.length === 0 ? (
        <div className="vide">
          <h2>{t('Rien de nouveau')}</h2>
          <p>{t('Confirmations, refus et relances de vos réservations apparaîtront ici.')}</p>
        </div>
      ) : (
        <div className="pile">
          {nonLues.length ? (
            <button type="button" className="bouton discret" disabled={lectureEnCours} style={{ alignSelf: 'flex-end' }} onClick={() => void lire(nonLues)}>
              {t('Tout marquer comme lu')}
            </button>
          ) : null}
          {notifications.map((n) => {
            const cible = destinationNotification(n);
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
                  {n.reservation_id && !cible ? <span className="tertiaire petit" style={{ display: 'block' }}>{t('Ce contenu n’est plus accessible.')}</span> : null}
                </span>
                <span className="tertiaire chiffres">{o.dateHeure(n.created_at)}</span>
              </>
            );
            return cible ? (
              <Link key={n.id} href={cible} className="rangee notification-rangee" data-type={n.type} data-nouveau={nouvelle} onClick={() => { if (nouvelle) void lire([n.id]); }}>
                {contenu}
              </Link>
            ) : (
              // Sans page où mener, la cliquer suffit à la lire.
              <button key={n.id} type="button" className="rangee notification-rangee" data-type={n.type} data-nouveau={nouvelle} disabled={lectureEnCours} onClick={() => { if (nouvelle) void lire([n.id]); }}>
                {contenu}
              </button>
            );
          })}
        </div>
      )}
      <ReglagesTelephone moi={moi} />
    </div>
  );
}

export default function Notifications() {
  return <Connecte>{(moi) => <Liste key={moi.id} moi={moi} />}</Connecte>;
}
