import { useCallback, useEffect, useRef, useState } from 'react';
import type { MonActivite } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

/**
 * « Mon activité » du prestataire (`mon_activite()`, lot P1-2) : `undefined` pendant le chargement,
 * `null` pour qui n'a pas de fiche (client), sinon les blocs. `erreur` en cas d'échec réseau.
 */
export function useMonActivite() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [etat, setEtat] = useState<{ compte: string | undefined; activite: MonActivite | null | undefined; erreur: boolean }>(
    () => ({ compte: uid, activite: undefined, erreur: false }),
  );
  const requete = useRef(0);
  // Le rendu du nouveau compte précède les effets : il ne doit déjà plus lire l'ancien.
  const activite = etat.compte === uid ? etat.activite : undefined;
  const erreur = etat.compte === uid && etat.erreur;

  const recharger = useCallback(() => {
    const numero = ++requete.current;
    if (!uid) return setEtat({ compte: uid, activite: null, erreur: false });
    const echouer = () => {
      if (numero !== requete.current) return;
      setEtat((avant) => ({ compte: uid, activite: avant.compte === uid ? avant.activite : undefined, erreur: true }));
    };
    setEtat((avant) => ({ compte: uid, activite: avant.compte === uid ? avant.activite : undefined, erreur: false }));
    void supabase.rpc('mon_activite').then(({ data, error }) => {
      if (numero !== requete.current) return;
      if (error) return echouer();
      setEtat({ compte: uid, activite: (data ?? null) as unknown as MonActivite | null, erreur: false });
    }, echouer);
  }, [uid]);

  useEffect(() => {
    recharger();
    return () => { requete.current += 1; };
  }, [recharger]);
  return { activite, erreur, recharger };
}
