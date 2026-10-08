import { NON_INDEXEE } from '@/lib/seo';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { FormulaireAuth } from '@/components/FormulaireAuth';
import { tServeur } from '@/lib/langue-serveur';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { destinationSure } from '@/lib/destination';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Créer un compte'), robots: NON_INDEXEE };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ retour?: string | string[] }> }) {
  // Déjà connecté : inutile de montrer le formulaire, on va où il menait.
  const supabase = await supabaseServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { retour } = await searchParams;
    redirect(destinationSure(typeof retour === 'string' ? retour : null));
  }
  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <Suspense>
        <FormulaireAuth mode="inscription" />
      </Suspense>
    </div>
  );
}
