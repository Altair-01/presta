'use client';
import { useRouter } from 'next/navigation';
import { supabaseNavigateur } from '@/lib/supabase/client';

export function BoutonDeconnexion({ libelle }: { libelle: string }) {
  const router = useRouter();
  return (
    <button
      className="bouton vide"
      style={{ justifySelf: 'start', color: 'var(--erreur)', borderColor: 'rgba(224,138,138,0.5)' }}
      onClick={async () => {
        await supabaseNavigateur().auth.signOut();
        router.replace('/');
        router.refresh();
      }}
    >
      {libelle}
    </button>
  );
}
