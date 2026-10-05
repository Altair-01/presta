'use client';
import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';

type Blocage = { personne: string; nom: string; bloque_le: string };

/**
 * Personnes bloquées : elles ne peuvent plus écrire ni envoyer de demande. On
 * bloque depuis une conversation ; on lève le blocage ici.
 */
export function Blocages({ moi }: { moi: Pick<User, 'id'> }) {
  const o = useOutils();
  const { t } = o;
  const [blocages, setBlocages] = useState<Blocage[] | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  // Lecture ratée : on le dit, au lieu de cacher la section comme si elle était vide.
  const [echec, setEchec] = useState(false);
  const charger = useCallback(() => {
    supabaseNavigateur()
      .rpc('mes_blocages')
      .then(({ data, error }) => {
        setEchec(!!error);
        if (!error) setBlocages((data ?? []) as Blocage[]);
      });
  }, []);
  useEffect(charger, [charger]);

  async function lever(personne: string) {
    setEnCours(personne);
    setErreur(null);
    const { error } = await supabaseNavigateur().from('blocages').delete().eq('bloqueur_id', moi.id).eq('bloque_id', personne);
    setEnCours(null);
    if (error) setErreur(t('Blocage non levé. Vérifiez votre connexion, puis réessayez.'));
    charger();
  }

  if (echec && !blocages) {
    return (
      <section className="pile">
        <span className="titre-section">{t('Personnes bloquées')}</span>
        <p className="erreur" role="alert">
          {t('Impossible de charger ces informations.')}{' '}
          <button type="button" className="lien-compact" onClick={charger}>
            {t('Réessayer')}
          </button>
        </p>
      </section>
    );
  }
  if (!blocages?.length) return null;
  return (
    <section className="pile">
      <span className="titre-section">{t('Personnes bloquées')}</span>
      {blocages.map((b) => (
        <div key={b.personne} className="rangee">
          <span className="plein">
            <strong style={{ display: 'block' }}>{b.nom}</strong>
            <span className="tertiaire petit">{t('Bloqué le {date}', { date: o.dateCourte(b.bloque_le.slice(0, 10)) })}</span>
          </span>
          <button type="button" className="bouton discret petit" disabled={enCours === b.personne} onClick={() => lever(b.personne)}>
            {t('Débloquer')}
          </button>
        </div>
      ))}
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <p className="tertiaire petit">{t('Elles ne peuvent plus vous écrire ni vous envoyer de demande.')}</p>
    </section>
  );
}
