'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActivite } from './ContexteActivite';
import { CompteurActivite } from './SignauxActivite';
import { useT } from './Langue';

/** Liens de l'en-tête ; celui de la page courante est marqué. */
export function Navigation({ liens }: { liens: { href: string; libelle: string }[] }) {
  const chemin = usePathname();
  const t = useT();
  const { messages } = useActivite();
  const nav = useRef<HTMLElement>(null);

  // Sur téléphone, la navigation défile : le lien de la page courante reste en vue.
  useEffect(() => {
    const n = nav.current;
    const actif = n?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!n || !actif || n.scrollWidth <= n.clientWidth) return;
    n.scrollLeft = actif.offsetLeft - n.offsetLeft - 16;
  }, [chemin]);

  return (
    <nav aria-label="Navigation" ref={nav}>
      {liens.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-label={l.href === '/messages' && messages ? t('Messages non lus : {n}', { n: messages }) : undefined}
          aria-current={chemin === l.href || chemin.startsWith(l.href + '/') ? 'page' : undefined}
        >
          {l.libelle}
          {l.href === '/messages' ? <CompteurActivite nombre={messages} /> : null}
        </Link>
      ))}
    </nav>
  );
}
