'use client';
import { useEffect, useRef, useState } from 'react';

/** Protection des liens et rechargements. Aucun brouillon professionnel n'est stocké sur disque. */
export function useModifications(valeur: string, pret: boolean) {
  const [base, setBase] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const sortieAutorisee = useRef(false);
  useEffect(() => { if (pret && base === null) setBase(valeur); }, [pret, base, valeur]);
  const modifie = pret && base !== null && base !== valeur;
  useEffect(() => {
    if (!modifie) return;
    const sortir = (e: BeforeUnloadEvent) => { if (!sortieAutorisee.current) { e.preventDefault(); e.returnValue = ''; } };
    const lien = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
      const destination = new URL(a.href, window.location.href);
      if (destination.pathname === window.location.pathname && destination.search === window.location.search && destination.origin === window.location.origin) return;
      e.preventDefault(); e.stopPropagation(); setDestination(a.href);
    };
    window.addEventListener('beforeunload', sortir);
    document.addEventListener('click', lien, true);
    return () => { window.removeEventListener('beforeunload', sortir); document.removeEventListener('click', lien, true); };
  }, [modifie]);
  return {
    modifie, destination, accepter: () => setBase(valeur), rester: () => setDestination(null),
    quitter: () => { if (destination) { sortieAutorisee.current = true; window.location.assign(destination); } },
  };
}
