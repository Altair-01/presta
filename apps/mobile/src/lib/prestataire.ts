import { useCallback, useEffect, useRef, useState } from 'react';
import type { Prestataire } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

/** Fiche du prestataire connecté : null s'il n'en a pas encore créé. */
export function useMaFiche() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [etat, setEtat] = useState<{ compte: string | undefined; fiche: Prestataire | null | undefined; erreur: boolean }>(
    () => ({ compte: uid, fiche: undefined, erreur: false }),
  );
  // Une session nouvelle n'hérite ni de la fiche précédente ni de son état « absente ».
  const fiche = etat.compte === uid ? etat.fiche : undefined;
  const erreur = etat.compte === uid && etat.erreur;
  const requete = useRef(0);

  const charger = useCallback(() => {
    const numero = ++requete.current;
    if (!uid) {
      setEtat({ compte: uid, fiche: null, erreur: false });
      return;
    }
    const echouer = () => {
      if (numero !== requete.current) return;
      setEtat((avant) => ({ compte: uid, fiche: avant.compte === uid ? avant.fiche : undefined, erreur: true }));
    };
    setEtat((avant) => ({ compte: uid, fiche: avant.compte === uid ? avant.fiche : undefined, erreur: false }));
    void supabase
      .from('prestataires')
      .select('*')
      .eq('profil_id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (numero !== requete.current) return;
        if (error) return echouer();
        setEtat({ compte: uid, fiche: data, erreur: false });
      }, echouer);
  }, [uid]);

  useEffect(() => {
    charger();
    return () => { requete.current += 1; };
  }, [charger]);
  return { fiche, erreur, recharger: charger, uid };
}
