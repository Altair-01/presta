import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

type Lu = { fiche: string | undefined; prestations: number | undefined; horaires: boolean | undefined; echec: boolean };

/**
 * Prestations actives et horaires de la semaine de la fiche ; relu au retour sur l'écran.
 * `undefined` : pas encore lu. Une lecture ratée le dit (`echec`) et garde ce qui était déjà connu.
 */
export function usePreparation(ficheId: string | undefined) {
  const [etat, setEtat] = useState<Lu>({ fiche: ficheId, prestations: undefined, horaires: undefined, echec: false });
  const requete = useRef(0);
  const charger = useCallback(() => {
    const numero = ++requete.current;
    if (!ficheId) return setEtat({ fiche: ficheId, prestations: undefined, horaires: undefined, echec: false });
    // Une autre fiche (changement de compte) n'hérite pas des nombres de la précédente.
    const connu = (avant: Lu) => (avant.fiche === ficheId ? avant : { fiche: ficheId, prestations: undefined, horaires: undefined, echec: false });
    setEtat((avant) => ({ ...connu(avant), echec: false }));
    void Promise.all([
      supabase.from('prestations').select('id', { count: 'exact', head: true }).eq('prestataire_id', ficheId).eq('actif', true),
      supabase.from('disponibilites_hebdo').select('id', { count: 'exact', head: true }).eq('prestataire_id', ficheId),
    ]).then(([p, h]) => {
      if (numero !== requete.current) return;
      setEtat((avant) => {
        const a = connu(avant);
        return {
          fiche: ficheId,
          prestations: p.error ? a.prestations : p.count ?? 0,
          horaires: h.error ? a.horaires : (h.count ?? 0) > 0,
          echec: !!(p.error || h.error),
        };
      });
    }, () => {
      if (numero === requete.current) setEtat((avant) => ({ ...connu(avant), echec: true }));
    });
  }, [ficheId]);
  useEffect(() => {
    charger();
    return () => { requete.current += 1; };
  }, [charger]);
  const courant = etat.fiche === ficheId;
  return {
    prestationsActives: courant ? etat.prestations : undefined,
    horairesPublies: courant ? etat.horaires : undefined,
    echec: courant && etat.echec,
    recharger: charger,
  };
}
