import Link from 'next/link';
import type { Etape } from '@/lib/seo';

/** Fil d'Ariane visible ; sa version BreadcrumbList va dans le JSON-LD de la page (lib/seo.ts, filAriane). */
export function FilAriane({ etapes, libelle }: { etapes: Etape[]; libelle: string }) {
  return (
    <nav aria-label={libelle} className="fil-ariane">
      <ol>
        {etapes.map((e, i) => (
          <li key={i}>
            {e.chemin && i < etapes.length - 1 ? <Link href={e.chemin}>{e.nom}</Link> : <span aria-current="page">{e.nom}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
