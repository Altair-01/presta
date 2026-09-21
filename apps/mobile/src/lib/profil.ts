import { useEffect, useState } from 'react';
import type { Profil } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';

export function useProfil() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [profil, setProfil] = useState<Profil | null>(null);

  useEffect(() => {
    if (!uid) {
      setProfil(null);
      return;
    }
    supabase
      .from('profils')
      .select('*')
      .eq('id', uid)
      .single()
      .then(({ data }) => setProfil(data as Profil | null));
  }, [uid]);

  return { session, profil, uid };
}
