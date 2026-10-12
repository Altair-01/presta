/**
 * Échelle typographique à onze rôles — charte « Orange » (12/10/2026).
 *
 * Inter partout (`@expo-google-fonts/inter`, 400 à 800), une famille par graisse :
 * `polices` dit laquelle charger pour chaque graisse (Android ne déduit pas la
 * graisse d'une famille personnalisée). Tailles du handoff « 2a Orange » :
 * titre de fiche 26/30, section 21, barre 19/23, nom de carte 17/20, corps 15–16,
 * secondaire 13/17, badge 11–12.
 *
 * Plancher : rien sous Caption 2, réservé aux métadonnées redondantes. Les
 * montants en FCFA ne descendent jamais sous Headline.
 */
export type Graisse = '400' | '500' | '600' | '700' | '800';

export interface RoleTypo {
  fontSize: number;
  lineHeight: number;
  fontWeight: Graisse;
  letterSpacing: number;
}

export const typeScale = {
  largeTitle: { fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -0.7 },
  title1: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6 },
  title2: { fontSize: 21, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4 },
  title3: { fontSize: 19, lineHeight: 23, fontWeight: '800', letterSpacing: 0 },
  headline: { fontSize: 17, lineHeight: 21, fontWeight: '700', letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400', letterSpacing: 0 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '500', letterSpacing: 0 },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
  footnote: { fontSize: 13, lineHeight: 17, fontWeight: '400', letterSpacing: 0 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0 },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '600', letterSpacing: 0.1 },
} as const satisfies Record<string, RoleTypo>;

export type RoleTypographique = keyof typeof typeScale;

/** Famille Inter à charger pour chaque graisse (noms de `@expo-google-fonts/inter`). */
export const polices: Record<Graisse, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  '800': 'Inter_800ExtraBold',
};
