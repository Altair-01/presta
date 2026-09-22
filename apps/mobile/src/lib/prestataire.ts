import { useCallback, useEffect, useState } from 'react';
import type { Prestataire } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

/** Fiche du prestataire connecté : null s'il n'en a pas encore créé. */
export function useMaFiche() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [fiche, setFiche] = useState<Prestataire | null | undefined>(undefined);

  const charger = useCallback(() => {
    if (!uid) {
      setFiche(null);
      return;
    }
    supabase
      .from('prestataires')
      .select('*')
      .eq('profil_id', uid)
      .maybeSingle()
      .then(({ data }) => setFiche(data));
  }, [uid]);

  useEffect(charger, [charger]);
  return { fiche, recharger: charger, uid };
}
