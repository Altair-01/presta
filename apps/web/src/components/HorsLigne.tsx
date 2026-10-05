'use client';
import { useEffect, useState } from 'react';
import { useT } from './Langue';

/**
 * Bandeau « hors ligne » (audit UX du 05/10/2026) : sur une connexion mobile
 * qui coupe, on sait pourquoi plus rien ne charge. Le site n'a pas de mode
 * hors ligne : une page pas encore ouverte ne s'affichera qu'au retour du réseau.
 */
export function HorsLigne() {
  const t = useT();
  const [horsLigne, setHorsLigne] = useState(false);
  useEffect(() => {
    const suivre = () => setHorsLigne(!navigator.onLine);
    suivre();
    addEventListener('online', suivre);
    addEventListener('offline', suivre);
    return () => {
      removeEventListener('online', suivre);
      removeEventListener('offline', suivre);
    };
  }, []);
  if (!horsLigne) return null;
  return (
    <p className="bandeau-hors-ligne" role="status">
      {t('Hors ligne : vérifiez votre connexion.')}
    </p>
  );
}
