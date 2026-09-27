'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { PrestationAvecOptions } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { dureeAffichee, libelleForme, prixAffiche } from '@/lib/outils';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const [etat, setEtat] = useState<{ fiche: string | null; prestations: PrestationAvecOptions[] } | null>(null);
  useEffect(() => {
    const supabase = supabaseNavigateur();
    (async () => {
      const { data: fiche } = await supabase.from('prestataires').select('id').eq('profil_id', moi.id).maybeSingle();
      if (!fiche) return setEtat({ fiche: null, prestations: [] });
      const { data } = await supabase.from('prestations').select('*, prestation_options(*)').eq('prestataire_id', fiche.id).order('created_at');
      setEtat({ fiche: fiche.id, prestations: (data ?? []) as unknown as PrestationAvecOptions[] });
    })();
  }, [moi.id]);

  if (!etat) return <div className="page" aria-busy="true" />;
  if (!etat.fiche) {
    return (
      <div className="page etroite vide">
        <h2>{t('Créez d’abord votre fiche')}</h2>
        <p>{t('Vos prestations s’y rattachent : votre métier décide de ce qui vous est proposé par défaut.')}</p>
        <Link className="bouton vide" href="/espace/fiche">
          {t('Créer ma fiche')}
        </Link>
      </div>
    );
  }
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Mes prestations')}</h1>
        <p className="secondaire">{t('Ce que vos clients peuvent réserver')}</p>
      </div>
      {etat.prestations.length === 0 ? (
        <div className="vide">
          <h2>{t('Aucune prestation pour l’instant')}</h2>
          <p>{t('Ajoutez ce que vous proposez : les clients verront le prix, la durée et pourront vous réserver.')}</p>
        </div>
      ) : (
        <div className="pile">
          {etat.prestations.map((p) => {
            const details = [libelleForme(o, p.forme), dureeAffichee(o, p.duree_minutes)].filter(Boolean).join(' · ');
            return (
              <Link key={p.id} className="carte" href={`/espace/prestations/${p.id}`} style={{ opacity: p.actif ? 1 : 0.6 }} aria-label={t('Modifier {titre}', { titre: p.titre })}>
                <div className="ligne entre">
                  <h3>{o.catalogue(p.titre)}</h3>
                  <span className="laiton chiffres">{prixAffiche(o, p)}</span>
                </div>
                <span className="tertiaire">{p.actif ? details : t('Masquée · {details}', { details })}</span>
              </Link>
            );
          })}
        </div>
      )}
      <Link className="bouton vide" href="/espace/prestations/nouvelle" style={{ justifySelf: 'start' }}>
        {t('Ajouter une prestation')}
      </Link>
    </div>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Liste moi={moi} />}</Connecte>;
}
