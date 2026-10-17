'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** Pages ouvertes sans numéro : la saisie elle-même, l'aide et les textes juridiques. */
const LIBRES = ['/compte/telephone', '/aide', '/en/aide', '/conditions', '/confidentialite', '/mentions-legales'];

/**
 * Numéro de portable obligatoire (17/10/2026) : une personne connectée sans numéro est menée à
 * /compte/telephone, d'où elle ne repart qu'en l'enregistrant (ou en se déconnectant). Le layout
 * relit l'état à chaque rendu serveur (connexion, enregistrement, rechargement).
 */
export function TelephoneRequis({ manquant }: { manquant: boolean }) {
  const chemin = usePathname();
  const router = useRouter();
  const libre = LIBRES.some((p) => chemin === p || chemin.startsWith(`${p}/`));
  useEffect(() => {
    if (manquant && !libre) router.replace(`/compte/telephone?retour=${encodeURIComponent(chemin)}`);
  }, [manquant, libre, chemin, router]);
  return null;
}
