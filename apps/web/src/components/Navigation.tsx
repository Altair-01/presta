'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Liens de l'en-tête ; celui de la page courante est marqué. */
export function Navigation({ liens }: { liens: { href: string; libelle: string }[] }) {
  const chemin = usePathname();
  return (
    <nav aria-label="Navigation">
      {liens.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={chemin === l.href || chemin.startsWith(l.href + '/') ? 'page' : undefined}
        >
          {l.libelle}
        </Link>
      ))}
    </nav>
  );
}
