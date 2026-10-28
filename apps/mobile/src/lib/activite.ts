import { useCallback, useEffect, useState } from 'react';
import type { MonActivite } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

/**
 * « Mon activité » du prestataire (`mon_activite()`, lot P1-2) : `undefined` pendant le chargement,
 * `null` pour qui n'a pas de fiche (client), sinon les blocs. `erreur` en cas d'échec réseau.
 */
export function useMonActivite() {
  const { session } = useSession();
  const [activite, setActivite] = useState<MonActivite | null | undefined>(undefined);
  const [erreur, setErreur] = useState(false);

  const recharger = useCallback(() => {
    if (!session) return setActivite(null);
    setErreur(false);
    supabase.rpc('mon_activite').then(({ data, error }) => {
      if (error) return setErreur(true);
      setActivite((data ?? null) as unknown as MonActivite | null);
    });
  }, [session]);

  useEffect(recharger, [recharger]);
  return { activite, erreur, recharger };
}
