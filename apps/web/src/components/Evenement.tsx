'use client';
import { useEffect } from 'react';
import { evenement, type NomEvenement } from '@/lib/evenements';

/** Un événement de parcours au chargement d'une page serveur (lib/evenements.ts). */
export function Evenement({ nom, proprietes }: { nom: NomEvenement; proprietes?: Record<string, string | number | boolean | null> }) {
  useEffect(() => {
    evenement(nom, proprietes);
    // Une fois par page affichée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
