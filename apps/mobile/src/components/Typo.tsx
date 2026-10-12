import { Text, type TextProps } from 'react-native';
import { typeScale, useTheme, type Palette } from '../theme';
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
  return (
    <Text
      style={[
        typeScale[niveau],
        { color: couleur ?? tons[ton](c) },
        centre && { textAlign: 'center' },
        chiffres && { fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    />
  );
}
