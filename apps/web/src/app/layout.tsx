import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { Entete } from '@/components/Entete';
import { FournisseurLangue } from '@/components/Langue';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';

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

export default async function Racine({ children }: { children: React.ReactNode }) {
  const [langue, moi, t] = await Promise.all([langueServeur(), moiServeur(), tServeur()]);
  return (
    <html lang={langue}>
      <body>
        <FournisseurLangue langue={langue}>
          <Entete moi={moi} />
          <main>{children}</main>
          <footer className="pied">
            <div className="dedans">
              <span>© {new Date().getFullYear()} Presta Konnect</span>
              <span className="ligne">
                <Link href="/">{t('Accueil')}</Link>
                <Link href="/categories">{t('Catégories')}</Link>
              </span>
            </div>
          </footer>
        </FournisseurLangue>
      </body>
    </html>
  );
}
