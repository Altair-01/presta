import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  palettes,
  typeScale,
  spacing,
  radius,
  size,
  elevation,
  glass,
  type Palette,
  type Scheme,
} from '@presta/design-tokens';

export { typeScale, spacing, radius, size, elevation, glass };
export type { Palette, Scheme };

export interface Theme {
  scheme: Scheme;
  c: Palette;
}

/**
 * Thème courant, clair ou sombre selon le réglage du téléphone.
 *
 * Police : on ne déclare aucune famille, donc le système s'applique — SF Pro
 * sur iOS. Sur Android, la maquette prévoit Inter ; tant qu'elle n'est pas
 * embarquée, Roboto (police système) la remplace.
 */
export function useTheme(): Theme {
  const scheme: Scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  return useMemo(() => ({ scheme, c: palettes[scheme] }), [scheme]);
}

/** Styles recalculés seulement quand le thème change. */
export function useStyles<T>(fabrique: (t: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => fabrique(theme), [theme]);
}
