/**
 * Palette de marque Presta.
 * Ancrée dans l'univers de la cérémonie sénégalaise :
 * indigo profond (teinture), laiton, rose bougainvillier, ton os (tissu).
 * Ne pas remplacer par une palette générique de starter Expo.
 */
export const colors = {
  // Fonds sombres — dominante de la marque
  indigo900: '#0D1133',
  indigo800: '#161C4C',
  indigo700: '#242C6E',
  indigo600: '#343E8E',

  // Accents
  brass: '#C9A04B',
  brassSoft: '#E0C084',
  bloom: '#DE4F77', // rose bougainvillier — accent principal / actions
  bloomDark: '#C84268',

  // Neutres clairs
  bone: '#F4EFE3',
  boneDim: '#BDB5A4',
  cream: '#F7F4EC',

  // Sémantique
  success: '#5FBF8B',
  danger: '#E08A8A',

  // Surfaces
  card: '#1A2058',
  line: 'rgba(244,239,227,0.16)',

  // Texte
  ink: '#2B211D',
  muted: '#6B6157',
  white: '#FFFFFF',
} as const;

export type ColorToken = keyof typeof colors;
