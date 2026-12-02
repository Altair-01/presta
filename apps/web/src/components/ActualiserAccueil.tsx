'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from './Langue';

/** Pas de polling : une lecture fraîche au retour sur la page, au plus toutes les 15 s. */
export function ActualiserAccueil({ erreur = false }: { erreur?: boolean }) {
  const router = useRouter();
  const t = useT();
  useEffect(() => {
    let derniere = Date.now();
    const retour = () => {
      if (document.visibilityState !== 'visible' || Date.now() - derniere < 15_000) return;
      derniere = Date.now();
      router.refresh();
    };
    window.addEventListener('focus', retour);
    document.addEventListener('visibilitychange', retour);
    return () => {
      window.removeEventListener('focus', retour);
      document.removeEventListener('visibilitychange', retour);
    };
  }, [router]);
  return erreur ? <button type="button" className="bouton vide" onClick={() => router.refresh()}>{t('Réessayer')}</button> : null;
}
