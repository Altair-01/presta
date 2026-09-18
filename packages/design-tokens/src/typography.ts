/**
 * Échelle typographique Presta.
 * Titres : serif display (personnalité).
 * Texte : sans-serif (lisibilité).
 * Les familles réelles sont chargées côté app mobile via expo-font ;
 * ici on ne définit que les rôles et l'échelle.
 */
export const fontFamily = {
  serif: 'Fraunces', // titres, chiffres marquants
  sans: 'Archivo', // texte courant, boutons, labels
} as const;

export const fontSize = {
  display: 40,
  h1: 30,
  h2: 22,
  h3: 18,
  body: 16,
  bodySm: 14,
  caption: 12,
  micro: 10,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const lineHeight = {
  tight: 1.1,
  snug: 1.3,
  normal: 1.5,
  relaxed: 1.65,
} as const;
