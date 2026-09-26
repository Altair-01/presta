import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormulaireAuth } from '@/components/FormulaireAuth';
import { tServeur } from '@/lib/langue-serveur';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Créer un compte') };
}

export default function Page() {
  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <Suspense>
        <FormulaireAuth mode="inscription" />
      </Suspense>
    </div>
  );
}
