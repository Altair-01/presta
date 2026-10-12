import {
  orange,
  typeScale as echelle,
  polices,
  spacing,
  radius,
  size,
  elevation,
  glass,
  mise,
  type Graisse,
  type Palette,
  type RoleTypographique,
} from '@presta/design-tokens';

export { spacing, radius, size, elevation, glass, mise, polices };
export type { Palette };

export interface Theme {
  scheme: 'light';
  c: Palette;
}

/**
 * Échelle de l'appli : chaque rôle porte sa famille Inter. La graisse est dans la
 * famille (`Inter_700Bold`…), pas dans `fontWeight` : Android ne la déduirait pas,
 * et iOS l'épaissirait une seconde fois. Un champ de saisie qui prend
 * `typeScale.body` est donc en Inter sans rien d'autre.
 */
export const typeScale = Object.fromEntries(
  Object.entries(echelle).map(([role, { fontWeight, ...reste }]) => [
    role,
    { ...reste, fontFamily: polices[fontWeight as Graisse] },
  ]),
) as Record<RoleTypographique, { fontSize: number; lineHeight: number; letterSpacing: number; fontFamily: string }>;

/** Famille Inter d'une graisse donnée par un style (`'600'`, `'bold'`…). */
export function police(graisse: string | number | undefined): string {
  const g = String(graisse ?? '400');
  if (g === 'bold') return polices['700'];
  if (g === 'normal') return polices['400'];
  return polices[(['400', '500', '600', '700', '800'].includes(g) ? g : Number(g) >= 800 ? '800' : '400') as Graisse];
}

/**
 * Charte « Orange » (12/10/2026, handoff « 2a Orange ») : clair uniquement, quel que
 * soit le réglage du téléphone. Les palettes sombre et Émeraude restent dans les tokens.
 */
const theme: Theme = { scheme: 'light', c: orange };

export function useTheme(): Theme {
  return theme;
}
