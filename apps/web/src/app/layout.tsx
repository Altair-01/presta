import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import './tailwind.css';
import { FournisseurLangue } from '@/components/Langue';
import { en } from '@presta/i18n';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { ADRESSE_SITE, INDEXATION_OUVERTE } from '@/lib/indexation';
import { estSiteEnLigne } from '@/lib/robots';
import { MESURE_ACTIVE } from '@/lib/mesure';
import { SurveillanceSession } from '@/components/SurveillanceSession';
import { FournisseurToasts } from '@/components/Toasts';
import { Mesure } from '@/components/Mesure';
import { BandeauCookies } from '@/components/BandeauCookies';
import { COOKIE_CONSENTEMENT, lireConsentement } from '@/lib/consentement';

// Inter (charte « Orange ») : servie par le site lui-même (next/font la télécharge à la
// compilation), aucune requête vers Google depuis le navigateur.
// Police variable : un seul fichier pour toutes les graisses. Pas de préchargement : Firefox le
// signalait « non utilisé » alors que la page s'en sert (22/10/2026) ; la feuille de style la charge
// aussitôt, et la police de repli calibrée (« Inter Fallback ») évite tout saut de mise en page.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap', preload: false });

export const viewport: Viewport = { themeColor: '#FFFAF5' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return {
    metadataBase: new URL(ADRESSE_SITE),
    title: { default: 'Presta Konnect', template: '%s · Presta Konnect' },
    applicationName: 'Presta Konnect',
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
    // Google affiche dans ses résultats une icône carrée, multiple de 48 px : la 48 et la 192 en PNG,
    // plus favicon.ico pour les lecteurs qui ne lisent que lui.
    icons: {
      icon: [
        { url: '/favicon.svg', type: 'image/svg+xml' },
        { url: '/icon-48.png', sizes: '48x48', type: 'image/png' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      shortcut: '/favicon.ico',
      apple: '/apple-touch-icon.png',
    },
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
  // Choix de la personne sur les traceurs facultatifs (bandeau de la première visite).
  const consentement = lireConsentement((await cookies()).get(COOKIE_CONSENTEMENT)?.value);
  // Mesure d'audience et de performance : une fois activée (lib/mesure.ts), sur le site en ligne
  // seulement (en local, Vercel ne sert pas ses scripts), et après l'accord de la personne.
  const mesure = MESURE_ACTIVE && consentement === 'mesure' && estSiteEnLigne((await headers()).get('host'));
  return (
    <html lang={langue} className={inter.variable}>
      <body>
        <FournisseurLangue langue={langue} dictionnaire={langue === 'en' ? en : undefined}>
          <FournisseurToasts>
            {children}
            <SurveillanceSession />
            <BandeauCookies choix={consentement} />
          </FournisseurToasts>
        </FournisseurLangue>
        {mesure ? <Mesure /> : null}
      </body>
    </html>
  );
}
