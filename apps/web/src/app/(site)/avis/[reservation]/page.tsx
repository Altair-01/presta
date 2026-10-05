'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { SELECTION_RESERVATION, resumeCreneau, type ReservationListee } from '@/lib/reservations';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';

function Formulaire({ reservationId, moi }: { reservationId: string; moi: User }) {
  const o = useOutils();
  const { t } = o;
  const router = useRouter();
  const [r, setR] = useState<ReservationListee | null | undefined>(undefined);
  const [note, setNote] = useState(0);
  const [commentaire, setCommentaire] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  const libelles = [t('Décevant'), t('Passable'), t('Correct'), t('Très bien'), t('Excellent')];

  useEffect(() => {
    supabaseNavigateur()
      .from('reservations')
      .select(SELECTION_RESERVATION)
      .eq('id', reservationId)
      .maybeSingle()
      .then(({ data, error }) => {
        // Une panne n'est pas une réservation « introuvable ».
        if (error) return setEchec(true);
        setEchec(false);
        setR((data as unknown as ReservationListee) ?? null);
      });
  }, [reservationId, essai]);

  if (r === undefined && echec) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      </div>
    );
  }
  if (r === undefined) return <Chargement />;
  if (r === null) {
    return (
      <div className="page etroite vide">
        <h2>{t('Réservation introuvable')}</h2>
        <p>{t('Elle a peut-être été supprimée.')}</p>
      </div>
    );
  }

  async function publier() {
    if (!note || !r) return setErreur(t('Choisissez une note.'));
    setEnvoi(true);
    const { error } = await supabaseNavigateur().from('avis').insert({
      reservation_id: r.id,
      prestataire_id: r.prestataire_id,
      client_id: moi.id,
      note,
      commentaire: commentaire.trim() || null,
    });
    setEnvoi(false);
    if (error) {
      return setErreur(error.code === '23505' ? t('Vous avez déjà laissé un avis pour cette prestation.') : t('Avis non enregistré. Vérifiez votre connexion, puis réessayez.'));
    }
    router.push(`/prestataires/${r.prestataire_id}`);
  }

  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Votre avis')}</h1>
        <p className="secondaire">{[r.prestataire?.nom_entreprise, resumeCreneau(o, r)].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="pile">
        <div className="ligne" role="radiogroup" aria-label={t('Votre avis')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className="bouton vide"
              role="radio"
              aria-checked={note === n}
              aria-label={t('{n} sur 5, {libelle}', { n, libelle: libelles[n - 1] })}
              style={{ fontSize: 22, color: n <= note ? 'var(--laiton)' : undefined }}
              onClick={() => setNote(n)}
            >
              ★
            </button>
          ))}
        </div>
        <span className="secondaire">{note ? libelles[note - 1] : t('Touchez une étoile')}</span>
      </div>
      <label className="champ">
        {t('Votre commentaire (facultatif)')}
        <textarea value={commentaire} maxLength={1000} placeholder={t('Ponctualité, qualité, rapport qualité-prix…')} onChange={(e) => setCommentaire(e.target.value)} />
      </label>
      <p className="tertiaire">{t('Publié avec votre prénom et vos initiales. Il ne peut plus être retiré ensuite.')}</p>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      <button className="bouton plein" disabled={envoi} onClick={publier} style={{ justifySelf: 'start' }}>
        {t('Publier mon avis')}
      </button>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ reservation: string }> }) {
  const { reservation } = use(params);
  return <Connecte>{(moi) => <Formulaire reservationId={reservation} moi={moi} />}</Connecte>;
}
