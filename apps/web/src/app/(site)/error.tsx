'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';

/**
 * Une page n'a pas pu s'afficher (base injoignable, panne) : on le dit, sans
 * détail technique, avec de quoi réessayer. Le détail reste dans les journaux
 * du serveur, sous l'empreinte de l'erreur.
 */
export default function Erreur({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useOutils();
  return (
    <div className="page etroite vide" role="alert">
      <h1>{t('Cette page n’a pas pu s’afficher.')}</h1>
      <p>{t('Vérifiez votre connexion, puis réessayez. Si le problème continue, écrivez-nous.')}</p>
      <div className="ligne">
        <button className="bouton plein" onClick={reset}>
          {t('Réessayer')}
        </button>
        <Link className="bouton vide" href="/">
          {t('Accueil')}
        </Link>
      </div>
    </div>
  );
}
