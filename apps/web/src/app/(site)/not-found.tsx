import Link from 'next/link';
import { tServeur } from '@/lib/langue-serveur';

/** Adresse inconnue, fiche absente ou retirée : une page du site, dans la langue choisie. */
export default async function Introuvable() {
  const t = await tServeur();
  return (
    <div className="page etroite vide">
      <h1>{t('Cette page n’existe pas.')}</h1>
      <p>{t('Le lien est peut-être ancien, ou la fiche n’est plus publiée.')}</p>
      <div className="ligne">
        <Link className="bouton plein" href="/recherche">
          {t('Rechercher un prestataire')}
        </Link>
        <Link className="bouton vide" href="/">
          {t('Accueil')}
        </Link>
      </div>
    </div>
  );
}
