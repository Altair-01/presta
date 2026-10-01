'use client';
import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { useUtilisateur } from '@/lib/client/session';

/**
 * Réservé aux personnes connectées : sinon, direction la connexion, avec retour
 * ici — paramètres compris (« /litiges/nouveau?reservation=… »).
 */
export function Connecte({ children }: { children: (moi: User) => ReactNode }) {
  const moi = useUtilisateur();
  const router = useRouter();
  const chemin = usePathname();
  useEffect(() => {
    if (moi === null) router.replace(`/connexion?retour=${encodeURIComponent(chemin + window.location.search)}`);
  }, [moi, router, chemin]);
  if (!moi) return <div className="page" aria-busy="true" />;
  return <>{children(moi)}</>;
}
