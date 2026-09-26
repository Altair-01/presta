'use client';
import { useRouter } from 'next/navigation';
import { sessionChangee } from '@/lib/supabase/client';
import { fermerSession } from '@/app/actions/compte';

/**
 * Déconnexion de ce navigateur seulement ; « tous les appareils » révoque en
 * plus les sessions ouvertes ailleurs (téléphone, autre ordinateur).
 */
export function BoutonDeconnexion({ libelle, libellePartout, confirmation }: { libelle: string; libellePartout: string; confirmation: string }) {
  const router = useRouter();

  async function sortir(scope: 'local' | 'global') {
    if (scope === 'global' && !confirm(confirmation)) return;
    await fermerSession(scope);
    await sessionChangee();
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="ligne">
      <button className="bouton vide" style={{ color: 'var(--erreur)', borderColor: 'rgba(224,138,138,0.5)' }} onClick={() => sortir('local')}>
        {libelle}
      </button>
      <button className="bouton discret" onClick={() => sortir('global')}>
        {libellePartout}
      </button>
    </div>
  );
}
