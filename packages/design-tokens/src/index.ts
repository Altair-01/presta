export { colors } from './colors';
export type { ColorToken } from './colors';
export { fontFamily, fontSize, fontWeight, lineHeight } from './typography';
export { spacing, radius, shadow } from './spacing';

import { colors } from './colors';
import { fontFamily, fontSize, fontWeight, lineHeight } from './typography';
import { spacing, radius, shadow } from './spacing';

/** Thème agrégé, prêt à passer à un provider côté mobile. */
export const theme = {
  colors,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  spacing,
  radius,
  shadow,
} as const;

export type Theme = typeof theme;
