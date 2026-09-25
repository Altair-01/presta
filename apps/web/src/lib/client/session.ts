'use client';
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabaseNavigateur } from '../supabase/client';

/** L'utilisateur connecté côté navigateur ; `undefined` tant qu'on ne sait pas. */
export function useUtilisateur(): User | null | undefined {
  const [utilisateur, setUtilisateur] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    const supabase = supabaseNavigateur();
    supabase.auth.getUser().then(({ data }) => setUtilisateur(data.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUtilisateur(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return utilisateur;
}
