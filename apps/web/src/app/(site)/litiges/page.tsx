'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { libelleMotifLitige, libelleStatutLitige } from '@/lib/litiges';

type Litige = { id: string; cree_le: string; maj_le: string; statut: string; motif: string; date: string; prestation: string | null; prestataire: string; ouvert_par_moi: boolean };

function Liste() {
  const o = useOutils();
  const { t } = o;
  const [litiges, setLitiges] = useState<Litige[] | null>(null);
  const [echec, setEchec] = useState(false);
  const charger = useCallback(() => {
    setEchec(false);
    supabaseNavigateur()
      .rpc('mes_litiges')
      .then(({ data, error }) => (error ? setEchec(true) : setLitiges((data ?? []) as Litige[])));
  }, []);
  useEffect(charger, [charger]);
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Mes litiges')}</h1>
        <p className="secondaire">{t('Un problème avec une réservation ? L’équipe Presta Konnect examine chaque litige avec les deux parties.')}</p>
      </div>
      {echec ? (
        <ErreurChargement onReessayer={charger} />
      ) : litiges === null ? null : litiges.length === 0 ? (
        <div className="vide">
          <h2>{t('Aucun litige')}</h2>
          <p>{t('Pour signaler un problème, ouvrez la réservation concernée dans « Réservations ».')}</p>
          <Link className="bouton vide" href="/reservations">
            {t('Réservations')}
          </Link>
        </div>
      ) : (
        <div className="pile">
          {litiges.map((l) => (
            <Link key={l.id} className="rangee" href={`/litiges/${l.id}`}>
              <span className="plein">
                <strong style={{ display: 'block' }}>{libelleMotifLitige(o, l.motif)}</strong>
                <span className="secondaire petit">
                  {l.prestataire} · {o.dateCourte(l.date)}
                  {l.ouvert_par_moi ? '' : ` · ${t('ouvert par l’autre partie')}`}
                </span>
              </span>
              <span className="tertiaire">{libelleStatutLitige(o, l.statut)}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Litiges() {
  return <Connecte>{() => <Liste />}</Connecte>;
}
