import { useCallback, useEffect, useRef, useState } from 'react';
import type { Prestataire } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

/** Fiche du prestataire connecté : null s'il n'en a pas encore créé. */
export function useMaFiche() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [etat, setEtat] = useState<{ compte: string | undefined; fiche: Prestataire | null | undefined }>(
    () => ({ compte: uid, fiche: undefined }),
  );
  // Une session nouvelle n'hérite ni de la fiche précédente ni de son état « absente ».
  const fiche = etat.compte === uid ? etat.fiche : undefined;
  const requete = useRef(0);

  const charger = useCallback(() => {
    const numero = ++requete.current;
    if (!uid) {
      setEtat({ compte: uid, fiche: null });
      return;
    }
    supabase
      .from('prestataires')
      .select('*')
      .eq('profil_id', uid)
      .maybeSingle()
      .then(({ data }) => {
        if (numero === requete.current) setEtat({ compte: uid, fiche: data });
      });
  }, [uid]);

  useEffect(() => {
    charger();
    return () => { requete.current += 1; };
  }, [charger]);
  return { fiche, recharger: charger, uid };
}
