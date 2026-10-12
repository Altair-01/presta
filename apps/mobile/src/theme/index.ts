import {
  dark,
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
  scheme: 'dark';
  c: Palette;
}

/**
 * L'application est en thème sombre uniquement, quel que soit le réglage du
 * téléphone (décision produit). La palette claire reste dans les tokens pour
 * la future version web.
 *
 * Police : aucune famille déclarée, donc SF Pro sur iOS. Sur Android, Roboto
 * remplace Inter tant qu'elle n'est pas embarquée.
 */
const theme: Theme = { scheme: 'dark', c: dark };

export function useTheme(): Theme {
  return theme;
}
