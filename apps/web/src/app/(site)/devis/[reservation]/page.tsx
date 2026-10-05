'use client';
import { nomClient } from '@presta/schemas';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Proposition } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { momentDemande, SELECTION_RESERVATION, type ReservationListee } from '@/lib/reservations';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import Link from 'next/link';

type Ligne = { libelle: string; montant: string };
const montantDe = (s: string) => Number(s.replace(/\D/g, '') || 0);

/** Le devis du prestataire : des lignes, un total, une validité. */
function Formulaire({ reservationId, moiId }: { reservationId: string; moiId: string }) {
  const o = useOutils();
  const { t, fcfa } = o;
  const router = useRouter();
  const supabase = supabaseNavigateur();
  const [reservation, setReservation] = useState<ReservationListee | null | undefined>(undefined);
  const [lignes, setLignes] = useState<Ligne[]>([{ libelle: '', montant: '' }]);
  const [remplace, setRemplace] = useState(false);
  const [validite, setValidite] = useState(7);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    Promise.all([
      supabase.from('reservations').select(SELECTION_RESERVATION).eq('id', reservationId).maybeSingle(),
      supabase.from('propositions').select('*').eq('reservation_id', reservationId).eq('statut', 'envoyee').maybeSingle(),
    ]).then(([{ data: r, error: e1 }, { data: p, error: e2 }]) => {
      if (e1 || e2) return setEchec(true);
      setEchec(false);
      const res = (r as unknown as ReservationListee) ?? null;
      setReservation(res);
      const enCours = p as Proposition | null;
      if (enCours) {
        setRemplace(true);
        setLignes(enCours.lignes.map((l) => ({ libelle: l.libelle, montant: String(l.montant_fcfa) })));
        setMessage(enCours.message ?? '');
      } else if (res) {
        setLignes([{ libelle: res.prestation_titre ?? o.catalogue(res.prestataire?.categories?.label) ?? t('Prestation'), montant: res.estimation_fcfa ? String(res.estimation_fcfa) : '' }]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reservationId, essai]);

  if (reservation === undefined && echec) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      </div>
    );
  }
  if (reservation === undefined) return <Chargement />;
  if (reservation === null) {
    return (
      <div className="page etroite vide">
        <h2>{t('Réservation introuvable')}</h2>
        <p>{t('Elle a peut-être été supprimée.')}</p>
      </div>
    );
  }
  // Le devis est l'affaire du prestataire ; le serveur refuserait l'envoi de toute façon.
  if (reservation.prestataire?.profil_id !== moiId) {
    return (
      <div className="page etroite vide">
        <h2>{t('Seul le prestataire de cette réservation peut envoyer un devis.')}</h2>
        {reservation.conversation_id ? (
          <Link className="bouton vide" href={`/messages/${reservation.conversation_id}`}>
            {t('Retour à la conversation')}
          </Link>
        ) : null}
      </div>
    );
  }
  const total = lignes.reduce((s, l) => s + montantDe(l.montant), 0);
  const changer = (i: number, champ: keyof Ligne, v: string) => setLignes((x) => x.map((l, j) => (j === i ? { ...l, [champ]: v } : l)));

  async function envoyer() {
    const propres = lignes.map((l) => ({ libelle: l.libelle.trim(), montant_fcfa: montantDe(l.montant) })).filter((l) => l.libelle || l.montant_fcfa);
    if (!propres.length || propres.some((l) => !l.libelle)) return setErreur(t('Chaque ligne a besoin d’un libellé et d’un montant.'));
    if (total <= 0) return setErreur(t('Le total du devis doit être supérieur à zéro.'));
    setEnvoi(true);
    const { error } = await supabase.rpc('proposer_devis', {
      reservation: reservationId,
      lignes: propres,
      message: message.trim() || undefined,
      validite_jours: validite,
    });
    setEnvoi(false);
    if (error) {
      return setErreur(
        error.hint === 'demande_close'
          ? t('Cette demande n’attend plus de réponse.')
          : error.hint === 'lignes_invalides'
            ? t('Chaque ligne a besoin d’un libellé et d’un montant.')
            : error.hint === 'bloque'
              ? t('Vous ne pouvez plus écrire dans cette conversation.')
              : t('Devis non envoyé. Vérifiez votre connexion, puis réessayez.'),
      );
    }
    router.push(reservation?.conversation_id ? `/messages/${reservation.conversation_id}` : '/messages');
  }

  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{remplace ? t('Modifier le devis') : t('Envoyer un devis')}</h1>
        {reservation ? <p className="secondaire">{[nomClient(reservation.client?.nom_complet, reservation.client_id, t('Client')), momentDemande(o, reservation)].filter(Boolean).join(' · ')}</p> : null}
        {remplace ? <p className="secondaire petit">{t('Le devis déjà envoyé sera remplacé par celui-ci.')}</p> : null}
      </div>
      <section className="pile">
        <h2>{t('Détail')}</h2>
        {lignes.map((l, i) => (
          <div key={i} className="carte" style={{ gridTemplateColumns: '1fr 180px auto', alignItems: 'end' }}>
            <label className="champ">
              {t('Ligne {n}', { n: i + 1 })}
              <input value={l.libelle} maxLength={120} placeholder={t('Repas pour 80 personnes')} onChange={(e) => changer(i, 'libelle', e.target.value)} />
            </label>
            <label className="champ">
              {t('Montant en FCFA')}
              <input inputMode="numeric" value={l.montant} maxLength={8} onChange={(e) => changer(i, 'montant', e.target.value.replace(/\D/g, ''))} />
            </label>
            {lignes.length > 1 ? (
              <button type="button" className="bouton discret" aria-label={t('Retirer la ligne {n}', { n: i + 1 })} onClick={() => setLignes((x) => x.filter((_, j) => j !== i))}>
                ✕
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {lignes.length < 20 ? (
          <button type="button" className="bouton discret" style={{ justifySelf: 'start' }} onClick={() => setLignes((x) => [...x, { libelle: '', montant: '' }])}>
            + {t('Ajouter une ligne')}
          </button>
        ) : null}
      </section>
      <section className="pile">
        <h2>{t('Valable')}</h2>
        <div className="puces">
          {[3, 7, 14].map((n) => (
            <button key={n} type="button" className="puce" aria-pressed={validite === n} onClick={() => setValidite(n)}>
              {n === 3 ? t('3 jours') : n === 7 ? t('7 jours') : t('14 jours')}
            </button>
          ))}
        </div>
      </section>
      <label className="champ">
        {t('Message au client')}
        <textarea value={message} maxLength={1000} placeholder={t('Conditions, ce qui est compris ou non')} onChange={(e) => setMessage(e.target.value)} />
      </label>
      <div className="carte ligne entre">
        <strong className="chiffres">{t('Total : {prix}', { prix: fcfa(total) })}</strong>
        <button className="bouton plein" disabled={envoi} onClick={envoyer}>
          {remplace ? t('Envoyer le nouveau devis') : t('Envoyer le devis')}
        </button>
      </div>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ reservation: string }> }) {
  const { reservation } = use(params);
  return <Connecte>{(moi) => <Formulaire reservationId={reservation} moiId={moi.id} />}</Connecte>;
}
