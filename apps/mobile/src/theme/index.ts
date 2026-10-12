import {
  light,
  typeScale,
  spacing,
  radius,
  size,
  elevation,
  glass,
  mise,
  type Palette,
} from '@presta/design-tokens';

export { typeScale, spacing, radius, size, elevation, glass, mise };
export type { Palette };

export interface Theme {
  scheme: 'light';
  c: Palette;
}

/**
 * L'application est en thème clair « Émeraude », celui du site, quel que soit le
 * réglage du téléphone (décision produit du 12/10/2026 ; sombre auparavant). La
 * palette sombre reste dans les tokens.
 *
 * Police : aucune famille déclarée, donc SF Pro sur iOS. Sur Android, Roboto
 * remplace Inter tant qu'elle n'est pas embarquée.
 */
const theme: Theme = { scheme: 'light', c: light };

export function useTheme(): Theme {
  return theme;
}
