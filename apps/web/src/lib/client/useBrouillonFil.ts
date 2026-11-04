'use client';
import { useCallback, useSyncExternalStore } from 'react';
import { lireBrouillon, ecrireBrouillon, suivreBrouillons } from './brouillons-fil';

export function useBrouillonFil(compte: string, fil: string) {
  const lire = useCallback(() => lireBrouillon(compte, fil), [compte, fil]);
  const texte = useSyncExternalStore(suivreBrouillons, lire, () => '');
  const ecrire = useCallback((valeur: string) => ecrireBrouillon(compte, fil, valeur), [compte, fil]);
  return [texte, ecrire] as const;
}
