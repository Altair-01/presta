import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './tailwind.css';
import { FournisseurLangue } from '@/components/Langue';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { ADRESSE_SITE, INDEXATION_OUVERTE } from '@/lib/indexation';
import { estSiteEnLigne } from '@/lib/robots';
import { MESURE_ACTIVE } from '@/lib/mesure';
import { SurveillanceSession } from '@/components/SurveillanceSession';
import { FournisseurToasts } from '@/components/Toasts';
import { Mesure } from '@/components/Mesure';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return {
    metadataBase: new URL(ADRESSE_SITE),
    title: { default: 'Presta Konnect', template: '%s · Presta Konnect' },
    applicationName: 'Presta Konnect',
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
    icons: { icon: '/favicon.svg' },
    // Par défaut, une page n'est pas indexée : seules les pages publiques qui le déclarent
    // (lib/seo.ts, metadonnees) le sont, et seulement une fois le référencement ouvert
    // (lib/indexation). Une page ajoutée sans y penser reste ainsi hors des moteurs.
    robots: { index: false, follow: INDEXATION_OUVERTE },
    // Search Console : le jeton de vérification (variable du projet Vercel), s'il est posé. La
    // vérification par le DNS (TXT chez IONOS) s'en passe.
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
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
