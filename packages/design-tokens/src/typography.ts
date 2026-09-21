/**
 * Échelle typographique iOS à onze rôles — refonte 2026.
 *
 * SF Pro sur iOS (police système), Inter sur Android à métriques
 * équivalentes. Aucune police de marque à l'écran : Fraunces et Archivo sont
 * sorties de l'interface.
 *
 * Plancher : rien sous Caption 2, réservé aux métadonnées redondantes. Les
 * montants en FCFA ne descendent jamais sous Headline.
 */
export interface RoleTypo {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700';
  letterSpacing: number;
}

export const typeScale = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.3 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.2 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.15 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.1 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400', letterSpacing: -0.1 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.05 },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: 0 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.1 },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '500', letterSpacing: 0.2 },
} as const satisfies Record<string, RoleTypo>;

export type RoleTypographique = keyof typeof typeScale;
