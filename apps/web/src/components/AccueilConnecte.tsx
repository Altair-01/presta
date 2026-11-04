import Link from 'next/link';
import { Suspense } from 'react';
import { Chargement } from './Chargement';
import type { MonActivite, LigneActivite } from '@presta/types';
import type { Moi } from '@/lib/session-serveur';
import type { Outils } from '@/lib/outils';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { libelleStatut, momentDemande, SELECTION_RESERVATION, type ReservationListee } from '@/lib/reservations';
import { ActualiserAccueil } from './ActualiserAccueil';
import s from './accueil-connecte.module.css';

function versFil(r: { id: string; conversation_id: string | null }) {
  return r.conversation_id ? `/messages/${r.conversation_id}?reservation=${encodeURIComponent(r.id)}` : '/reservations';
}

type DonneesAccueil = { etat: 'erreur' } | { etat: 'prestataire'; activite: MonActivite | null; verifie: boolean }
  | { etat: 'client'; reservation: ReservationListee | null; valider: boolean };

async function chargerAccueil(moi: Moi): Promise<DonneesAccueil> {
  if (moi.roleCharge === false) return { etat: 'erreur' };
  const supabase = await supabaseServeur();
  try {
    if (moi.role === 'prestataire') {
      const [activite, fiche] = await Promise.all([
        supabase.rpc('mon_activite'),
        supabase.from('prestataires').select('verifie').eq('profil_id', moi.id).maybeSingle(),
      ]);
      if (activite.error || fiche.error) throw activite.error ?? fiche.error;
      return { etat: 'prestataire', activite: activite.data as unknown as MonActivite | null, verifie: fiche.data?.verifie ?? false };
    }
    const aujourdHui = new Date().toISOString().slice(0, 10);
    // Tri dans la base avant limite : aucun tri sur une page d'historique partielle.
    const [validation, prochaine] = await Promise.all([
      supabase.from('reservations').select(SELECTION_RESERVATION).eq('client_id', moi.id)
        .eq('statut', 'confirmee').eq('etat_prestation', 'declaree_terminee')
        .order('validation_echeance', { ascending: true, nullsFirst: false }).order('id').limit(1).maybeSingle(),
      supabase.from('reservations').select(SELECTION_RESERVATION).eq('client_id', moi.id)
        .in('statut', ['en_attente', 'confirmee']).eq('etat_prestation', 'a_venir')
        .or(`date_evenement.gte.${aujourdHui},date_fin.gte.${aujourdHui}`)
        .order('date_evenement').order('heure_debut', { nullsFirst: true }).order('id').limit(1).maybeSingle(),
    ]);
    if (validation.error || prochaine.error) throw validation.error ?? prochaine.error;
    return { etat: 'client', reservation: (validation.data ?? prochaine.data) as unknown as ReservationListee | null, valider: !!validation.data };
  } catch { return { etat: 'erreur' }; }
}

async function ContenuAccueilConnecte({ moi, o }: { moi: Moi; o: Outils }) {
  if (moi.role !== 'client' && moi.role !== 'prestataire') return null;
  const { t } = o;
  const donnees = await chargerAccueil(moi);
  let contenu;
  if (donnees.etat === 'erreur') {
    contenu = <div className="carte pile" role="alert">
      <p>{t('Impossible de charger votre activité.')}</p>
      <p className="secondaire">{t('Vos réservations et vos messages restent accessibles.')}</p>
      <ActualiserAccueil erreur />
      <div className={s.raccourcis}><Link href="/reservations">{t('Réservations')}</Link><Link href="/messages">{t('Messages')}</Link></div>
    </div>;
  } else if (donnees.etat === 'prestataire') {
    const { activite } = donnees;
    const blocs = activite ? [
      { titre: t('À répondre'), cle: 'a_repondre', bloc: activite.a_repondre },
      { titre: t('Clôtures'), cle: 'clotures', bloc: activite.clotures },
      { titre: t('Litiges'), cle: 'litiges', bloc: activite.litiges },
      { titre: t('Devis envoyés'), cle: 'devis', bloc: activite.devis },
      { titre: t('Aujourd’hui'), cle: 'aujourdhui', bloc: activite.aujourdhui },
      { titre: t('Prochains rendez-vous'), cle: 'a_venir', bloc: activite.a_venir },
    ] : [];
    const priorite = blocs.find((b) => b.bloc.nombre > 0);
    const ligne: LigneActivite | undefined = priorite?.bloc.elements[0];
    contenu = activite ? <>
      {!donnees.verifie ? <div className={`carte ${s.verification}`}><strong>{t('Fiche non vérifiée')}</strong><Link href="/espace/verification">{t('Suivre ma vérification')}</Link></div> : null}
      <div className={s.grille}>
        <article className={`carte pile ${s.priorite}`}>
          <p className={s.oeil}>{t('En priorité')}</p>
          <h2>{priorite?.titre ?? t('Aucune action sur une réservation pour le moment.')}</h2>
          {ligne ? <>
            <strong>{ligne.client}</strong>
            <p className="secondaire">{momentDemande(o, ligne)}{ligne.prestation_titre ? ` · ${o.catalogue(ligne.prestation_titre)}` : ''}</p>
            {priorite?.cle === 'clotures' ? <p className="secondaire">{ligne.etat_prestation === 'declaree_terminee' ? t('Déclarée terminée · en attente du client') : t('À déclarer terminée une fois réalisée')}</p> : null}
            <Link className={`bouton plein ${s.action}`} href={ligne.litige_id ? `/litiges/${ligne.litige_id}` : versFil(ligne)}>{ligne.litige_id ? t('Voir le litige') : t('Ouvrir la réservation')}</Link>
          </> : <p className="secondaire">{t('Vos demandes et vos prochains rendez-vous apparaîtront ici.')}</p>}
        </article>
        <div className="pile">
          <dl className={s.indicateurs}>
            {blocs.map((b) => <div key={b.titre}><dt>{b.titre}</dt><dd className="chiffres">{b.bloc.nombre}</dd></div>)}
          </dl>
          <Link className="bouton vide" href="/reservations">{t('Voir toute mon activité')}</Link>
        </div>
      </div>
      <div className={s.raccourcis}>
        <Link href="/espace/disponibilites">{t('Mes disponibilités')}</Link>
        <Link href="/espace/fiche">{t('Ma fiche')}</Link>
        <Link href="/messages">{t('Messages')}</Link>
      </div>
    </> : <article className="carte pile">
      <h2>{t('Préparez votre activité')}</h2>
      <p className="secondaire">{t('Créez votre fiche, ajoutez vos prestations et renseignez vos disponibilités.')}</p>
      <Link className={`bouton plein ${s.action}`} href="/espace/fiche">{t('Créer ma fiche')}</Link>
    </article>;

  } else {
    const { reservation } = donnees;
    contenu = <div className={s.grille}>
      <article className={`carte pile ${s.priorite}`}>
        <p className={s.oeil}>{donnees.valider ? t('Une prestation attend votre confirmation') : reservation && reservation.date_evenement <= new Date().toISOString().slice(0, 10) ? t('À suivre aujourd’hui') : t('Votre prochaine réservation')}</p>
        {reservation ? <>
          <h2>{reservation.prestation_titre ? o.catalogue(reservation.prestation_titre) : t('Réservation')}</h2>
          <p><strong>{reservation.prestataire?.nom_entreprise ?? t('Prestataire')}</strong></p>
          <p className="secondaire">{momentDemande(o, reservation)}</p>
          <span className={`statut ${reservation.statut} ${s.etat}`}>{libelleStatut(o, reservation.statut)}</span>
          <Link className={`bouton plein ${s.action}`} href={versFil(reservation)}>{donnees.valider ? t('Examiner la prestation') : t('Ouvrir la réservation')}</Link>
        </> : <>
          <h2>{t('Un projet en tête ?')}</h2>
          <p className="secondaire">{t('Recherchez un professionnel et choisissez une date. Vos demandes apparaîtront ici.')}</p>
          <Link className={`bouton plein ${s.action}`} href="#rechercher-accueil">{t('Trouver un prestataire')}</Link>
        </>}
      </article>
      <div className={`carte pile ${s.suite}`}>
        <h2>{t('Retrouver mes échanges')}</h2>
        <p className="secondaire">{t('Reprenez une conversation ou consultez toutes vos réservations.')}</p>
        <Link className="bouton vide" href="/messages">{t('Messages')}</Link>
        <Link href="/reservations">{t('Toutes mes réservations')}</Link>
        <Link href="/favoris">{t('Favoris')}</Link>
      </div>
    </div>;

  }
  return <>
    {contenu}
    {donnees.etat !== 'erreur' ? <ActualiserAccueil /> : null}
  </>;
}

/** Le titre et la place de l'activité sont présents avant ses lectures réseau. */
export function AccueilConnecte({ moi, o }: { moi: Moi; o: Outils }) {
  return <section className={s.zone} aria-labelledby="titre-accueil-connecte">
    <div className={s.entete}><h1 id="titre-accueil-connecte">{moi.role === 'prestataire' ? o.t('Mon activité') : o.t('Votre espace')}</h1></div>
    <Suspense fallback={<div className={`${s.attente} ${moi.role === 'prestataire' ? s.attentePro : ''}`}><Chargement enLigne /></div>}>
      <ContenuAccueilConnecte moi={moi} o={o} />
    </Suspense>
  </section>;
}
