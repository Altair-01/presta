import { useCallback, useSyncExternalStore } from 'react';
import { garderBrouillonFil, lireBrouillonFil, suivreBrouillonsFil } from './brouillons-fil';

export function useBrouillonFil(compte: string | undefined, conversation: string | null) {
  const lire = useCallback(() => compte && conversation ? lireBrouillonFil(compte, conversation) : '', [compte, conversation]);
  const texte = useSyncExternalStore(suivreBrouillonsFil, lire, lire);
  const ecrire = useCallback((valeur: string) => {
    if (compte && conversation) garderBrouillonFil(compte, conversation, valeur);
  }, [compte, conversation]);
  return [texte, ecrire] as const;
}
