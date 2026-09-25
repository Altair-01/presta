'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';

type Dossier = { prestataire_id: string; nom_entreprise: string; categorie: string | null; ville: string | null; soumise_le: string; nb_pieces: number };

function Liste() {
  const o = useOutils();
  const { t } = o;
  const [dossiers, setDossiers] = useState<Dossier[] | null>(null);
  useEffect(() => {
    supabaseNavigateur()
      .rpc('dossiers_a_examiner')
      .then(({ data }) => setDossiers((data ?? []) as Dossier[]));
  }, []);
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Dossiers à examiner')}</h1>
        <p className="secondaire">{t('Premier arrivé, premier examiné')}</p>
      </div>
      {dossiers === null ? null : dossiers.length === 0 ? (
        <div className="vide">
          <h2>{t('Rien à examiner')}</h2>
          <p>{t('Les dossiers envoyés par les prestataires apparaîtront ici.')}</p>
        </div>
      ) : (
        <div className="pile">
          {dossiers.map((d) => (
            <Link key={d.prestataire_id} className="rangee" href={`/equipe/verifications/${d.prestataire_id}`}>
              <span className="plein">
                <strong style={{ display: 'block' }}>{d.nom_entreprise}</strong>
                <span className="secondaire petit">{[o.catalogue(d.categorie), d.ville].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="tertiaire chiffres">{o.dateCourte(d.soumise_le)}</span>
            </Link>
          ))}
          <p className="tertiaire">
            {dossiers.length > 1 ? t('{n} dossiers en attente', { n: dossiers.length }) : t('{n} dossier en attente', { n: dossiers.length })}
          </p>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <Connecte>{() => <Liste />}</Connecte>;
}
