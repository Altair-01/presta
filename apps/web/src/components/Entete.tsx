import Link from 'next/link';
import { Signe } from './Signe';
import { Navigation } from './Navigation';
import { MenuCompte } from './MenuCompte';
import { MenuMobile } from './MenuMobile';
import { SignauxActivite } from './SignauxActivite';
import { langueServeur, tServeur } from '@/lib/langue-serveur';
import { lien } from '@/lib/seo';
import type { Moi } from '@/lib/session-serveur';

/**
 * En-tête commun à tout le site : la recherche et la connexion d'abord. La
 * langue suit le navigateur ; son choix manuel est en bas de page.
 */
export async function Entete({ moi }: { moi: Moi | null }) {
  const [t, langue] = await Promise.all([tServeur(), langueServeur()]);
  const liens = [
    { href: '/recherche', libelle: t('Rechercher') },
    { href: lien(langue, '/services'), libelle: t('Métiers') },
    ...(moi
      ? [
          { href: '/messages', libelle: t('Messages') },
          { href: '/reservations', libelle: t('Réservations') },
          { href: '/favoris', libelle: t('Favoris') },
        ]
      : [{ href: '/devenir-prestataire', libelle: t('Devenir prestataire') }]),
    ...(moi?.role === 'prestataire' ? [{ href: '/espace', libelle: t('Espace prestataire') }] : []),
    ...(moi?.equipe ? [{ href: '/admin', libelle: t('Administration') }] : []),
  ];
  // Connecté (5 à 7 liens), la navigation ne tient pas à côté de la recherche :
  // elle passe sous la marque plutôt que de cacher ses derniers liens.
  return (
    <header className={`${liens.length > 3 ? 'entete entete-deux-lignes' : 'entete'}${moi ? ' entete-connectee' : ''}`}>
      <div className="barre">
        <Link className="marque" href={lien(langue, '/')} aria-label="Presta Konnect">
          <Signe />
          <span>Presta Konnect</span>
        </Link>
        <Navigation liens={liens} />
        <div className="compte">
          <form className="recherche-entete" action="/recherche" method="get" role="search">
            <label className="visuellement-cache" htmlFor="recherche-entete">
              {t('Rechercher un prestataire')}
            </label>
            <input id="recherche-entete" name="q" type="search" placeholder={t('Plombier, coiffeuse…')} enterKeyHint="search" />
            <button type="submit" className="bouton-icone" aria-label={t('Rechercher')}>
              <Loupe />
            </button>
          </form>
          <Link className="bouton-icone recherche-mobile" href="/recherche" aria-label={t('Rechercher')}>
            <Loupe />
          </Link>
          <div className="actions-compte">
          {moi ? (
            <><SignauxActivite /><MenuCompte nom={moi.nom} /></>
          ) : (
            // Sur téléphone, une icône ronde (comme le bouton Menu) ; le mot reste lu par les lecteurs d'écran.
            <Link className="bouton vide petit bouton-connexion" href="/connexion" aria-label={t('Connexion')} title={t('Connexion')}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
              </svg>
              <span className="libelle-connexion">{t('Connexion')}</span>
            </Link>
          )}
          </div>
          <MenuMobile liens={liens} visiteur={!moi} />
        </div>
      </div>
    </header>
  );
}

function Loupe() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </svg>
  );
}
