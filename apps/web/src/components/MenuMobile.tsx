'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from './Langue';
import { cn } from '@/lib/utils';
import { useActivite } from './ContexteActivite';
import { CompteurActivite } from './SignauxActivite';

/**
 * Navigation du téléphone (08/10/2026) : un bouton « Menu » dans l'en-tête, qui
 * ouvre sous lui un panneau avec les liens en grand (cibles de 48 px). Avant,
 * une seconde rangée de liens défilait de côté sous l'en-tête : étroite, et les
 * derniers liens passaient inaperçus. Échap, un lien ou un toucher à côté
 * ferment le panneau ; le focus revient au bouton.
 */
export function MenuMobile({ liens, visiteur }: { liens: { href: string; libelle: string }[]; visiteur: boolean }) {
  const t = useT();
  const id = useId();
  const chemin = usePathname();
  const { messages } = useActivite();
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  // Ouvert au clavier : le focus entre dans le panneau. Au toucher, non (sinon le
  // téléphone encadre le premier lien comme pour une navigation au clavier).
  const auClavier = useRef(false);

  // Une page ouverte depuis le panneau le referme.
  useEffect(() => setOuvert(false), [chemin]);

  useEffect(() => {
    if (!ouvert) return;
    if (auClavier.current) panneau.current?.querySelector<HTMLElement>('a')?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOuvert(false);
        bouton.current?.focus();
      }
    };
    const dehors = (e: PointerEvent) => {
      if (!panneau.current?.contains(e.target as Node) && !bouton.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('keydown', touche);
    document.addEventListener('pointerdown', dehors);
    return () => {
      document.removeEventListener('keydown', touche);
      document.removeEventListener('pointerdown', dehors);
    };
  }, [ouvert]);

  return (
    <div className="min-[721px]:hidden">
      <button
        ref={bouton}
        type="button"
        aria-expanded={ouvert}
        aria-controls={`${id}-panneau`}
        aria-label={ouvert ? t('Fermer le menu') : t('Menu')}
        onClick={(e) => {
          auClavier.current = e.detail === 0;
          setOuvert((o) => !o);
        }}
        className="grid size-11 place-items-center rounded-full border border-input bg-card text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {ouvert ? (
            <path d="M6 6l12 12M18 6 6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>
      <div
        ref={panneau}
        id={`${id}-panneau`}
        hidden={!ouvert}
        className="absolute inset-x-0 top-full border-b border-border bg-card px-[var(--gouttiere)] pb-5 pt-2 shadow-[0_18px_40px_rgba(13,40,30,0.12)]"
      >
        <nav aria-label={t('Navigation')} className="grid">
          {liens.map((l) => {
            const actif = chemin === l.href || chemin.startsWith(l.href + '/');
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-label={l.href === '/messages' && messages ? t('Messages non lus : {n}', { n: messages }) : undefined}
                aria-current={actif ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 items-center justify-between border-b border-border text-[17px] text-foreground no-underline last:border-b-0',
                  actif && 'font-semibold text-primary',
                )}
              >
                {l.libelle}
                {l.href === '/messages' ? <CompteurActivite nombre={messages} /> : null}
                <span aria-hidden="true" className="text-muted-foreground">
                  ›
                </span>
              </Link>
            );
          })}
        </nav>
        {visiteur ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/connexion" className="bouton plein">
              {t('Connexion')}
            </Link>
            <Link href="/inscription" className="bouton vide">
              {t('Créer un compte')}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
