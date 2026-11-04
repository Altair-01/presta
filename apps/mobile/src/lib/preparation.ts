import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

/** Prestations actives et horaires de la semaine de la fiche ; relu au retour sur l'écran. */
export function usePreparation(ficheId: string | undefined) {
  const [etat, setEtat] = useState<{ fiche: string | undefined; prestations: number | null; horaires: boolean | null }>(
    { fiche: ficheId, prestations: null, horaires: null },
  );
  const requete = useRef(0);
  const charger = useCallback(() => {
    const numero = ++requete.current;
    if (!ficheId) return setEtat({ fiche: ficheId, prestations: null, horaires: null });
    void Promise.all([
      supabase.from('prestations').select('id', { count: 'exact', head: true }).eq('prestataire_id', ficheId).eq('actif', true),
      supabase.from('disponibilites_hebdo').select('id', { count: 'exact', head: true }).eq('prestataire_id', ficheId),
    ]).then(([p, h]) => {
      if (numero !== requete.current) return;
      setEtat({ fiche: ficheId, prestations: p.error ? null : p.count ?? 0, horaires: h.error ? null : (h.count ?? 0) > 0 });
    }, () => {
      if (numero === requete.current) setEtat({ fiche: ficheId, prestations: null, horaires: null });
    });
  }, [ficheId]);
  useEffect(() => {
    charger();
    return () => { requete.current += 1; };
  }, [charger]);
  // Une autre fiche (changement de compte) n'hérite pas des nombres de la précédente.
  const courant = etat.fiche === ficheId;
  return {
    prestationsActives: courant ? etat.prestations : null,
    horairesPublies: courant ? etat.horaires : null,
    recharger: charger,
  };
}
