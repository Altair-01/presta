import { Platform } from 'react-native';
import { theme } from '@presta/design-tokens';

export { theme };
export type { Theme } from '@presta/design-tokens';

/**
 * Mapping des rôles typographiques vers des polices réelles.
 *
 * TODO (design) : déposer Fraunces-*.ttf et Archivo-*.ttf dans assets/fonts,
 * puis les charger via expo-font (voir src/theme/useAppFonts.ts) et remplacer
 * les valeurs ci-dessous par les noms de familles chargées.
 * En attendant, on retombe proprement sur des polices système proches
 * (serif pour les titres, système pour le texte) — l'app tourne sans les .ttf.
 */
export const fonts = {
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' })!,
  sans: Platform.select({ ios: 'System', android: 'sans-serif', default: 'System' })!,
};
