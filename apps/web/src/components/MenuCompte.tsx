'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { fermerSession } from '@/app/actions/compte';
import { useT } from './Langue';
import { cn } from '@/lib/utils';

/**
 * Menu du compte dans l'en-tête (08/10/2026) : initiale, puis Mon compte,
 * Notifications, Mes litiges et la déconnexion. Motif « menu » de l'ARIA :
 * flèches, Échap (le focus revient au bouton), clic à côté pour fermer.
 */
export function MenuCompte({ nom }: { nom: string | null }) {
  const t = useT();
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Ouvert au clavier : le focus va au premier choix ; au toucher ou à la souris, non.
  const auClavier = useRef(false);

  const elements = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const fermer = (rendreLeFocus = false) => {
    setOuvert(false);
    if (rendreLeFocus) bouton.current?.focus();
  };

  useEffect(() => {
    if (!ouvert) return;
    if (auClavier.current) elements()[0]?.focus();
    const dehors = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !bouton.current?.contains(e.target as Node)) fermer();
    };
    document.addEventListener('pointerdown', dehors);
    return () => document.removeEventListener('pointerdown', dehors);
  }, [ouvert]);

  async function sortir() {
    await fermerSession('local');
    window.location.replace('/');
  }

  const article = 'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-[15px] text-foreground no-underline hover:bg-muted focus-visible:bg-muted focus-visible:outline-none';
  return (
    <div className="relative">
      <button
        ref={bouton}
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={`${id}-menu`}
        onClick={(e) => {
          auClavier.current = e.detail === 0;
          setOuvert((o) => !o);
        }}
        className="menu-compte-bouton flex min-h-11 items-center gap-2 rounded-full border border-input bg-card py-1 pl-1 pr-3 text-[15px] font-semibold text-foreground hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold uppercase text-primary-foreground">
          {(nom?.trim()[0] ?? '·').toUpperCase()}
        </span>
        <span className="max-[560px]:sr-only">{t('Mon compte')}</span>
        <span aria-hidden="true" className={cn('chevron-compte text-xs transition-transform', ouvert && 'rotate-180')}>
          ▾
        </span>
      </button>
      <div
        ref={menu}
        id={`${id}-menu`}
        role="menu"
        tabIndex={-1}
        aria-label={t('Mon compte')}
        hidden={!ouvert}
        onKeyDown={(e) => {
          const liste = elements();
          const i = liste.indexOf(document.activeElement as HTMLElement);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            liste[(i + 1) % liste.length]?.focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            liste[(i - 1 + liste.length) % liste.length]?.focus();
          } else if (e.key === 'Escape') {
            fermer(true);
          } else if (e.key === 'Tab') {
            fermer();
          }
        }}
        className="absolute right-0 top-[calc(100%+8px)] z-30 grid min-w-56 gap-0.5 rounded-xl border border-border bg-card p-1.5 shadow-[0_14px_40px_rgba(13,40,30,0.14)]"
      >
        {nom ? <p className="px-3 pb-1.5 pt-1 text-[13px] text-muted-foreground">{nom}</p> : null}
        <Link role="menuitem" tabIndex={-1} href="/compte" className={article} onClick={() => fermer()}>
          {t('Mon compte')}
        </Link>
        <Link role="menuitem" tabIndex={-1} href="/notifications" className={article} onClick={() => fermer()}>
          {t('Notifications')}
        </Link>
        <Link role="menuitem" tabIndex={-1} href="/litiges" className={article} onClick={() => fermer()}>
          {t('Mes litiges')}
        </Link>
        <hr className="my-1 border-0 border-t border-border" />
        <button role="menuitem" tabIndex={-1} type="button" className={cn(article, 'text-destructive')} onClick={sortir}>
          {t('Se déconnecter')}
        </button>
      </div>
    </div>
  );
}
