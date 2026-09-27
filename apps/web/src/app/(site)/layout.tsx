import Link from 'next/link';
import { Entete } from '@/components/Entete';
import { SynchroLangue } from '@/components/SynchroLangue';
import { tServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';

/** La plateforme : en-tête, contenu, pied de page. */
export default async function Site({ children }: { children: React.ReactNode }) {
  const [moi, t] = await Promise.all([moiServeur(), tServeur()]);
  return (
    <>
      <Entete moi={moi} />
      <SynchroLangue compte={moi?.id ?? null} />
      <main>{children}</main>
      <footer className="pied">
        <div className="dedans">
          <span>© {new Date().getFullYear()} Presta Konnect</span>
          <span className="ligne">
            <a href="/">{t('Accueil')}</a>
            <Link href="/categories">{t('Catégories')}</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
