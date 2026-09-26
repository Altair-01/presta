import type { Metadata } from 'next';
import './globals.css';
import { FournisseurLangue } from '@/components/Langue';
import { langueServeur, tServeur } from '@/lib/langue-serveur';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return {
    title: { default: 'Presta Konnect', template: '%s · Presta Konnect' },
    description: t('Des prestataires vérifiés partout au Sénégal : recherchez, écrivez, réservez.'),
    icons: { icon: '/favicon.svg' },
    // Bêta : rien n'est indexé tant que le lancement n'est pas décidé.
    robots: { index: false, follow: false },
  };
}

/** Racine commune : la plateforme (site) et l'espace administrateur (admin). */
export default async function Racine({ children }: { children: React.ReactNode }) {
  const langue = await langueServeur();
  return (
    <html lang={langue}>
      <body>
        <FournisseurLangue langue={langue}>{children}</FournisseurLangue>
      </body>
    </html>
  );
}
