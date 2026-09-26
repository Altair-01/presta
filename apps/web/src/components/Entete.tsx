import Link from 'next/link';
import { Signe } from './Signe';
import { BoutonLangue } from './BoutonLangue';
import { Navigation } from './Navigation';
import { tServeur } from '@/lib/langue-serveur';
import type { Moi } from '@/lib/session-serveur';

export async function Entete({ moi }: { moi: Moi | null }) {
  const t = await tServeur();
  const liens = [
    { href: '/recherche', libelle: t('Rechercher') },
    { href: '/categories', libelle: t('Catégories') },
    ...(moi
      ? [
          { href: '/messages', libelle: t('Messages') },
          { href: '/reservations', libelle: t('Réservations') },
          { href: '/favoris', libelle: t('Favoris') },
        ]
      : []),
    ...(moi?.role === 'prestataire' ? [{ href: '/espace', libelle: t('Espace prestataire') }] : []),
    ...(moi?.role === 'admin' ? [{ href: '/equipe/verifications', libelle: t('Équipe') }] : []),
  ];
  return (
    <header className="entete">
      <div className="barre">
        {/* Le site vitrine est une page statique : lien ordinaire, sans préchargement Next. */}
        <a className="marque" href="/">
          <Signe />
          <span>presta konnect</span>
        </a>
        <Navigation liens={liens} />
        <div className="compte">
          <BoutonLangue />
          {moi ? (
            <Link className="bouton vide petit" href="/compte">
              {t('Mon compte')}
            </Link>
          ) : (
            <Link className="bouton vide petit" href="/connexion">
              {t('Se connecter')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
