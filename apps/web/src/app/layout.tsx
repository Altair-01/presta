import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './tailwind.css';
import { FournisseurLangue } from '@/components/Langue';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { INDEXATION_OUVERTE } from '@/lib/indexation';
import { estSiteEnLigne } from '@/lib/robots';
import { MESURE_ACTIVE } from '@/lib/mesure';
import { SurveillanceSession } from '@/components/SurveillanceSession';
import { FournisseurToasts } from '@/components/Toasts';
import { Mesure } from '@/components/Mesure';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return {
    title: { default: 'Presta Konnect', template: '%s · Presta Konnect' },
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
    icons: { icon: '/favicon.svg' },
    // Rien n'est indexé tant que le lancement n'est pas décidé (voir lib/indexation).
    robots: INDEXATION_OUVERTE ? { index: true, follow: true } : { index: false, follow: false },
  };
}

/** Racine commune : la plateforme (site) et l'espace administrateur (admin). */
export default async function Racine({ children }: { children: React.ReactNode }) {
  const langue = await langueServeur();
  // Mesure d'audience et de performance : une fois activée (lib/mesure.ts), et
  // sur le site en ligne seulement (en local, Vercel ne sert pas ses scripts).
  const mesure = MESURE_ACTIVE && estSiteEnLigne((await headers()).get('host'));
  return (
    <html lang={langue}>
      <body>
        <FournisseurLangue langue={langue}>
          <FournisseurToasts>
            {children}
            <SurveillanceSession />
          </FournisseurToasts>
        </FournisseurLangue>
        {mesure ? <Mesure /> : null}
      </body>
    </html>
  );
}
