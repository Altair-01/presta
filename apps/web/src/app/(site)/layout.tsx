import Link from 'next/link';
import { ADRESSE_CONTACT } from '@presta/schemas';
import { Entete } from '@/components/Entete';
import { HorsLigne } from '@/components/HorsLigne';
import { Signe } from '@/components/Signe';
import { ChoixLangue } from '@/components/ChoixLangue';
import { SynchroLangue } from '@/components/SynchroLangue';
import { tServeur } from '@/lib/langue-serveur';
import { moiServeur } from '@/lib/session-serveur';

/** La plateforme : en-tête, contenu, pied de page (plan du site, langue, mentions). */
export default async function Site({ children }: { children: React.ReactNode }) {
  const [moi, t] = await Promise.all([moiServeur(), tServeur()]);
  return (
    <>
      <Entete moi={moi} />
      <SynchroLangue compte={moi?.id ?? null} />
      <main className="contenu-page">{children}</main>
      {/* L'administration a son propre bandeau (Coque). */}
      <HorsLigne />
      <footer className="pied">
        <div className="dedans pied-grille">
          <div className="pile">
            <Link className="marque" href="/">
              <Signe />
              <span>presta konnect</span>
            </Link>
            <p>{t('Des prestataires vérifiés partout au Sénégal.')}</p>
            <p>
              {t('Une question ?')}{' '}
              <a className="lien" href={`mailto:${ADRESSE_CONTACT}`}>
                {ADRESSE_CONTACT}
              </a>
            </p>
          </div>
          <nav className="pied-liens" aria-label={t('Plan du site')}>
            <Link href="/">{t('Accueil')}</Link>
            <Link href="/recherche">{t('Rechercher')}</Link>
            <Link href="/categories">{t('Métiers')}</Link>
            <Link href="/devenir-prestataire">{t('Devenir prestataire')}</Link>
            <Link href="/aide">{t('Aide')}</Link>
          </nav>
          <ChoixLangue />
        </div>
        <div className="dedans pied-mentions">
          <p className="pied-juridique">
            <Link href="/mentions-legales">{t('Mentions légales')}</Link>
            <Link href="/conditions">{t('Conditions d’utilisation')}</Link>
            <Link href="/confidentialite">{t('Politique de confidentialité')}</Link>
          </p>
          <p>{t('Presta Konnect met en relation des clients et des prestataires indépendants ; elle n’exécute pas les prestations et n’emploie pas les professionnels inscrits.')}</p>
          <p>© {new Date().getFullYear()} Presta Konnect</p>
        </div>
      </footer>
    </>
  );
}
