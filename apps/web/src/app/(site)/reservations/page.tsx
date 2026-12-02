'use client';
import { demandeDepassee, nomClient, teteDeSerie } from '@presta/schemas';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { etatDeFin, libelleStatut, resumeCreneau, SELECTION_RESERVATION, type ReservationListee } from '@/lib/reservations';
import type { Outils } from '@/lib/outils';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { AnnulerDemande } from '@/components/AnnulerDemande';
import { Chargement } from '@/components/Chargement';
import { MonActivite } from '@/components/MonActivite';
import type { MonActivite as Activite } from '@presta/types';
import { IllustrationVide } from '@/components/IllustrationVide';

/** La ligne d'état sous chaque réservation, selon le côté où l'on se trouve. */
function noteDe(o: Outils, r: ReservationListee, pourLePrestataire: boolean, tete = true): string {
  const { t, fcfa } = o;
  const date = (d: string) => new Date(d).toLocaleString(o.locale, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  // Fin de la prestation : déclarée, à confirmer, ou contestée.
  const fin = etatDeFin(o, r, pourLePrestataire);
  if (fin) return fin;
  if (!tete && r.serie_rang && r.serie_occurrences) {
    const rang = t('Date {rang} sur {total}', { rang: r.serie_rang, total: r.serie_occurrences });
    if (r.statut === 'en_attente') return t('{rang} · suit la réponse à la première date', { rang });
    if (r.statut === 'confirmee') return t('{rang} · date confirmée', { rang });
  }
  switch (r.statut) {
    case 'en_attente':
      // Créneau commencé sans réponse : il ne se confirme plus (27/10/2026).
      if (demandeDepassee(r)) {
        return pourLePrestataire
          ? t('Date passée sans réponse · refusez la demande pour la clore')
          : t('Date passée sans réponse du prestataire · vous pouvez annuler la demande');
      }
      if (pourLePrestataire) {
        return r.signalee_sans_reponse_le
          ? t('Sans réponse depuis 48 h · le client et l’équipe sont prévenus')
          : t('À répondre avant {date}', { date: date(r.reponse_attendue_avant) });
      }
      return r.signalee_sans_reponse_le
        ? t('Sans réponse sous 48 h · l’équipe Presta Konnect est prévenue')
        : (r.vue_le ? `${t('Vue par le prestataire')} · ` : '') + t('Réponse attendue avant {date}', { date: date(r.reponse_attendue_avant) });
    case 'confirmee':
      return [
        pourLePrestataire ? t('Créneau bloqué dans votre planning') : t('Date confirmée'),
        r.prix_convenu_fcfa !== null ? t('prix convenu : {fcfa}', { fcfa: fcfa(r.prix_convenu_fcfa) }) : null,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'refusee':
      return pourLePrestataire ? t('Demande refusée') : t('Date indisponible chez ce prestataire');
    case 'annulee':
      return t('Réservation annulée');
    case 'expiree':
      return pourLePrestataire ? t('Expirée sans réponse') : t('Expirée sans réponse du prestataire · vous pouvez en faire une autre');
    case 'terminee':
      return !pourLePrestataire && r.avis ? t('Prestation terminée · votre avis : {note}/5', { note: r.avis.note }) : t('Prestation terminée');
  }
  return '';
}

const PAGE = 50;

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const [reservations, setReservations] = useState<ReservationListee[] | null>(null);
  const [toutCharge, setToutCharge] = useState(false);
  const [echec, setEchec] = useState(false);
  // « Mon activité » (D6) : pour un prestataire, le tableau de bord ouvre la page ; null pour un client.
  const [activite, setActivite] = useState<Activite | null | undefined>(undefined);
  const [vue, setVue] = useState<'activite' | 'liste'>('activite');
  useEffect(() => {
    supabaseNavigateur()
      .rpc('mon_activite')
      .then(({ data, error }) => setActivite(error ? null : ((data ?? null) as unknown as Activite | null)));
  }, []);
  // Par pages de 50, dans l'ordre d'un index (date, puis identifiant).
  const page = useCallback(async (apres: ReservationListee | null) => {
    const { data, error } = await supabaseNavigateur()
      .rpc('mes_reservations', { limite: PAGE, ...(apres ? { avant_date: apres.date_evenement, avant_id: apres.id } : {}) })
      .select(SELECTION_RESERVATION);
    if (error) throw error;
    return (data ?? []) as unknown as ReservationListee[];
  }, []);
  const charger = useCallback(() => {
    setEchec(false);
    page(null).then(
      (liste) => {
        setReservations(liste);
        setToutCharge(liste.length < PAGE);
      },
      () => setEchec(true),
    );
  }, [page]);
  useEffect(charger, [charger]);
  async function plusAnciennes() {
    if (!reservations?.length) return;
    const suite = await page(reservations[reservations.length - 1]).catch(() => null);
    if (!suite) return setEchec(true);
    const deja = new Set(reservations.map((r) => r.id));
    setReservations([...reservations, ...suite.filter((r) => !deja.has(r.id))]);
    setToutCharge(suite.length < PAGE);
  }

  if (echec) {
    return (
      <div className="page etroite">
        <h1>{t('Réservations')}</h1>
        <ErreurChargement onReessayer={charger} />
      </div>
    );
  }
  if (reservations === null || activite === undefined) return <Chargement />;
  const onglets = activite ? (
    <div className="onglets-vue" role="group" aria-label={t('Affichage')}>
      <button type="button" aria-pressed={vue === 'activite'} onClick={() => setVue('activite')}>
        {t('Mon activité')}
      </button>
      <button type="button" aria-pressed={vue === 'liste'} onClick={() => setVue('liste')}>
        {t('Réservations')}
      </button>
    </div>
  ) : null;
  if (activite && vue === 'activite') {
    return (
      <div className="page">
        <h1>{t('Réservations')}</h1>
        {onglets}
        <MonActivite activite={activite} o={o} onToutes={() => setVue('liste')} />
      </div>
    );
  }
  const estPrestataire = (r: ReservationListee) => r.prestataire?.profil_id === moi.id;
  // Une demande à date passée ne se confirme plus : elle ne compte pas parmi celles à traiter.
  const aRepondre = (r: ReservationListee) =>
    estPrestataire(r) && r.statut === 'en_attente' && teteDeSerie(r, reservations) && !demandeDepassee(r);
  const triees = [...reservations.filter(aRepondre), ...reservations.filter((r) => !aRepondre(r))];
  const nbATraiter = reservations.filter(aRepondre).length;

  return (
    <div className="page etroite">
      <h1>{t('Réservations')}</h1>
      {onglets}
      {nbATraiter ? (
        <p className="laiton">
          {nbATraiter > 1 ? t('{n} demandes attendent votre réponse', { n: nbATraiter }) : t('{n} demande attend votre réponse', { n: nbATraiter })}
        </p>
      ) : null}
      {triees.length === 0 ? (
        <div className="vide">
          <IllustrationVide sujet="reservations" />
          <h2>{t('Aucune réservation')}</h2>
          <p>{t('Choisissez un prestataire dans Découvrir pour envoyer votre première demande.')}</p>
          <Link className="bouton vide" href="/recherche">
            {t('Rechercher')}
          </Link>
        </div>
      ) : (
        <div className="pile">
          {triees.map((r) => {
            const pro = estPrestataire(r);
            return (
              <article key={r.id} className="carte">
                <div className="ligne entre">
                  <strong>{pro ? nomClient(r.client?.nom_complet, r.client_id, t('Client')) : r.prestataire?.nom_entreprise ?? t('Prestataire')}</strong>
                  <span className={`statut ${r.statut}`}>{libelleStatut(o, r.statut)}</span>
                </div>
                <span className="secondaire">
                  {[resumeCreneau(o, r), o.catalogue(r.prestation_titre ?? r.prestataire?.categories?.label)].filter(Boolean).join(' · ')}
                </span>
                <span className="tertiaire">{noteDe(o, r, pro, teteDeSerie(r, reservations))}</span>
                <div className="ligne">
                  {r.conversation_id ? (
                    <Link className={`bouton ${aRepondre(r) ? 'plein' : 'vide'} petit`} href={`/messages/${r.conversation_id}?reservation=${r.id}`}>
                      {aRepondre(r)
                        ? t('Confirmer') + ' / ' + t('Refuser')
                        : !pro && r.etat_prestation === 'declaree_terminee'
                          ? t('Confirmer la prestation')
                          : t('Messages')}
                    </Link>
                  ) : null}
                  {r.statut === 'terminee' && !pro ? (
                    <Link className="bouton vide petit" href={`/prestataires/${r.prestataire_id}/reserver?depuis=${r.id}`}>
                      {t('Réserver à nouveau')}
                    </Link>
                  ) : null}
                  {r.statut === 'terminee' && !pro && !r.avis ? (
                    <Link className="bouton vide petit" href={`/avis/${r.id}`}>
                      {t('Laisser un avis')}
                    </Link>
                  ) : null}
                  {r.statut === 'confirmee' || r.statut === 'terminee' || r.statut === 'annulee' ? (
                    <Link className="bouton discret petit" href={`/litiges/nouveau?reservation=${r.id}`}>
                      {t('Signaler un problème')}
                    </Link>
                  ) : null}
                </div>
                {!pro && r.statut === 'en_attente' && teteDeSerie(r, reservations) ? <AnnulerDemande reservation={r} onAnnulee={charger} /> : null}
              </article>
            );
          })}
          {toutCharge ? null : (
            <button className="bouton discret" onClick={plusAnciennes}>
              {t('Réservations plus anciennes')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function Reservations() {
  return <Connecte>{(moi) => <Liste moi={moi} />}</Connecte>;
}
