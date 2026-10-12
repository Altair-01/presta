import { StyleSheet, Text, type TextProps } from 'react-native';
import { police, typeScale, useTheme, type Palette } from '../theme';
import { typeScale as echelle } from '@presta/design-tokens';
import type { RoleTypographique } from '@presta/design-tokens';

type Ton = 'primaire' | 'secondaire' | 'tertiaire' | 'desactive' | 'laiton' | 'erreur' | 'succes';

interface TypoProps extends TextProps {
  niveau?: RoleTypographique;
  ton?: Ton;
  /** Couleur explicite, prioritaire sur le ton (libellés sur l'action ou le laiton). */
  couleur?: string;
  centre?: boolean;
  /** Chiffres tabulaires : montants, notes et dates s'alignent d'une carte à l'autre. */
  chiffres?: boolean;
}

const tons: Record<Ton, (c: Palette) => string> = {
  primaire: (c) => c.texte,
  secondaire: (c) => c.texteSecondaire,
  tertiaire: (c) => c.texteTertiaire,
  desactive: (c) => c.texteDesactive,
  laiton: (c) => c.laitonTexte,
  erreur: (c) => c.erreur,
  succes: (c) => c.succes,
};

export function Typo({
  niveau = 'body',
  ton = 'primaire',
  couleur,
  centre,
  chiffres,
  style,
  ...rest
}: TypoProps) {
  const { c } = useTheme();
  // Un style local qui change la graisse change la famille Inter (voir theme/index.ts).
  const graisse = StyleSheet.flatten(style)?.fontWeight;
  return (
    <Text
      style={[
        typeScale[niveau],
        { fontFamily: police(graisse ?? echelle[niveau].fontWeight) },
        { color: couleur ?? tons[ton](c) },
        centre && { textAlign: 'center' },
        chiffres && { fontVariant: ['tabular-nums'] },
        style,
        graisse ? { fontWeight: undefined } : null,
      ]}
      {...rest}
    />
  );
}
