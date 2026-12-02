import type { ReactNode, SVGProps } from 'react';

const trace = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Un pictogramme par famille (clé du catalogue) ; un signe neutre sinon. */
const PICTOS: Record<string, ReactNode> = {
  evenementiel: <><path pathLength={1} d="M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z" /><path pathLength={1} d="M6 20.5h12" /></>,
  image: <><path pathLength={1} d="M4 8.5h3.2l1.4-2h6.8l1.4 2H20a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z" /><circle pathLength={1} cx="12" cy="13" r="3.4" /></>,
  beaute: <><circle pathLength={1} cx="6.5" cy="17.5" r="2.6" /><circle pathLength={1} cx="17.5" cy="17.5" r="2.6" /><path pathLength={1} d="M8.6 16 18 4M15.4 16 6 4" /></>,
  maison: <><path pathLength={1} d="M15.5 3.5a5 5 0 0 0-4.6 7l-7 7a2 2 0 0 0 2.8 2.8l7-7a5 5 0 1 0 1.8-9.8Z" /><path pathLength={1} d="M6.5 17.5h.01" /></>,
  mode: <><path pathLength={1} d="M8 3.5 12 7l4-3.5 4 2.5-3 4v10H7V10L4 6z" /><path pathLength={1} d="M9.5 3.5a2.5 2.5 0 0 0 5 0" /></>,
  auto: <><path pathLength={1} d="M3 13.5h18M5.5 13.5 7 8.2A2 2 0 0 1 8.9 6.7h6.2A2 2 0 0 1 17 8.2l1.5 5.3" /><path pathLength={1} d="M4 13.5v3.8h3v-1.5h10v1.5h3v-3.8" /><path pathLength={1} d="M6.5 16h.01M17.5 16h.01" /></>,
  domicile: <><path pathLength={1} d="M3.5 11 12 4l8.5 7" /><path pathLength={1} d="M5.5 9.8V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.8" /><path pathLength={1} d="M12 19v-4.5a1.8 1.8 0 1 1 3.6 0V19" /></>,
  pro: <><path pathLength={1} d="M12 6.5S9.8 4.5 6 4.5H3.5v13H6c3.8 0 6 2 6 2s2.2-2 6-2h2.5v-13H18c-3.8 0-6 2-6 2Z" /><path pathLength={1} d="M12 6.5v13" /></>,
};
const PICTO_NEUTRE = <><circle pathLength={1} cx="12" cy="12" r="7.5" /><path pathLength={1} d="M12 8.5v7M8.5 12h7" /></>;

type Place = Pick<SVGProps<SVGSVGElement>, 'x' | 'y' | 'width' | 'height'>;

/**
 * Le pictogramme d'une famille de métiers (accueil, repli des cartes sans photo). Décoratif.
 * Chaque trait a une longueur ramenée à 1 (`pathLength`) : une feuille de style peut le faire
 * se dessiner (`stroke-dasharray: 1`) sans connaître sa longueur réelle. `x`, `y`, `width` et
 * `height` le placent dans un autre dessin SVG.
 */
export function PictoFamille({ famille, className, ...place }: { famille?: string | null; className?: string } & Place) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} {...trace} {...place}>
      {(famille && PICTOS[famille]) || PICTO_NEUTRE}
    </svg>
  );
}

type Categorie = { id: string; key: string; label: string; parent_id: string | null };

/**
 * Libellé de métier → clé de sa famille, tiré du catalogue déjà chargé par la page
 * (rien de plus en base). Un métier libre (« Autre métier » nommé par le
 * prestataire) n'y figure pas : sa carte prend le signe neutre.
 */
export function famillesParMetier(categories: readonly Categorie[]): Map<string, string> {
  const cle = new Map(categories.filter((c) => c.parent_id === null).map((c) => [c.id, c.key]));
  const carte = new Map<string, string>();
  for (const c of categories) {
    const famille = c.parent_id ? cle.get(c.parent_id) : undefined;
    if (famille) carte.set(c.label, famille);
  }
  return carte;
}
