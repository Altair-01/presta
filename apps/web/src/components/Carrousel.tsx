'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from './Langue';
import { cn } from '@/lib/utils';

/**
 * Une rangée de cartes qui défile (08/10/2026) : au doigt sur téléphone, par
 * les flèches sur ordinateur (une souris ne fait pas défiler une bande
 * horizontale). Les cartes s'arrêtent bien alignées (scroll-snap). Aucune
 * bibliothèque : le défilement natif du navigateur, rien de plus.
 */
export function Carrousel({ libelle, children }: { libelle: string; children: ReactNode }) {
  const t = useT();
  const bande = useRef<HTMLDivElement>(null);
  const [bords, setBords] = useState({ debut: true, fin: false });

  useEffect(() => {
    const b = bande.current;
    if (!b) return;
    const mesurer = () => setBords({ debut: b.scrollLeft <= 4, fin: b.scrollLeft + b.clientWidth >= b.scrollWidth - 4 });
    mesurer();
    b.addEventListener('scroll', mesurer, { passive: true });
    window.addEventListener('resize', mesurer);
    return () => {
      b.removeEventListener('scroll', mesurer);
      window.removeEventListener('resize', mesurer);
    };
  }, []);

  const defiler = (sens: 1 | -1) => bande.current?.scrollBy({ left: sens * bande.current.clientWidth * 0.85, behavior: 'smooth' });
  const fleche = (sens: 1 | -1, desactivee: boolean) => (
    <button
      type="button"
      onClick={() => defiler(sens)}
      disabled={desactivee}
      aria-label={sens === 1 ? t('Suivants') : t('Précédents')}
      className={cn(
        'grid size-11 place-items-center rounded-full border border-input bg-card text-xl text-foreground shadow-sm transition-[color,border-color,scale] duration-150',
        // Appui à la souris ou au doigt seulement : ni au clavier, ni si l'on réduit les animations.
        'motion-safe:active:not-focus-visible:scale-95',
        'hover:border-primary hover:text-primary disabled:cursor-default disabled:opacity-35 disabled:hover:border-input disabled:hover:text-foreground',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
      )}
    >
      {sens === 1 ? '›' : '‹'}
    </button>
  );

  return (
    <div className="grid gap-3">
      <div className="flex justify-end gap-2 max-md:hidden">
        {fleche(-1, bords.debut)}
        {fleche(1, bords.fin)}
      </div>
      <div
        ref={bande}
        role="region"
        aria-label={libelle}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        // -mt-1 pt-1 : place pour le soulèvement de 2 px des cartes au survol (la bande rogne en hauteur).
        className="-mt-1 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pt-1 pb-2 [scrollbar-width:none] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  );
}

/** Une case du carrousel : largeur fixe, alignée au début au défilement ; toutes de la hauteur de la plus haute (grid : la carte remplit la case). */
export function CaseCarrousel({ children }: { children: ReactNode }) {
  return <div className="grid w-[min(82vw,290px)] shrink-0 snap-start">{children}</div>;
}
