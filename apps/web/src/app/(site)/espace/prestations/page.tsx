'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { PrestationAvecOptions } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { dureeAffichee, libelleForme, prixAffiche } from '@/lib/outils';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { IllustrationVide } from '@/components/IllustrationVide';

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const [etat, setEtat] = useState<{ fiche: string | null; prestations: PrestationAvecOptions[] } | null>(null);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    const supabase = supabaseNavigateur();
    setEchec(false);
    (async () => {
      const { data: fiche, error: eFiche } = await supabase.from('prestataires').select('id').eq('profil_id', moi.id).maybeSingle();
      if (eFiche) return setEchec(true);
      if (!fiche) return setEtat({ fiche: null, prestations: [] });
      const { data, error } = await supabase.from('prestations').select('*, prestation_options(*)').eq('prestataire_id', fiche.id).order('created_at');
      if (error) return setEchec(true);
      setEtat({ fiche: fiche.id, prestations: (data ?? []) as unknown as PrestationAvecOptions[] });
    })();
  }, [moi.id, essai]);

  if (echec) {
    return (
      <div className="page etroite">
        <h1>{t('Mes prestations')}</h1>
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      </div>
    );
  }
  if (!etat) return <Chargement />;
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
      <Link href="/espace">← {t('Préparation de votre activité')}</Link>
      <div className="pile">
        <h1>{t('Mes prestations')}</h1>
        <p className="secondaire">{t('Ce que vos clients peuvent réserver')}</p>
      </div>
      {etat.prestations.length === 0 ? (
        <div className="vide">
          <IllustrationVide sujet="fiche" />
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
