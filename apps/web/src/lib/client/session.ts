'use client';
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { ecouterSession, sessionNavigateur } from '../supabase/client';

/** L'utilisateur connecté côté navigateur ; `undefined` tant qu'on ne sait pas. */
export function useUtilisateur(): User | null | undefined {
  const [utilisateur, setUtilisateur] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let vivant = true;
    sessionNavigateur().then((s) => vivant && setUtilisateur(s?.user ?? null));
    const fin = ecouterSession((s) => setUtilisateur(s?.user ?? null));
    return () => {
      vivant = false;
      fin();
    };
  }, []);
  return utilisateur;
}
