import { Text, TextProps, StyleSheet } from 'react-native';
import { theme, fonts } from '../theme';

type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodySm' | 'caption';

interface TypoProps extends TextProps {
  variant?: Variant;
  color?: string;
  center?: boolean;
  serif?: boolean;
}

const sizeFor: Record<Variant, number> = {
  display: theme.fontSize.display,
  h1: theme.fontSize.h1,
  h2: theme.fontSize.h2,
  h3: theme.fontSize.h3,
  body: theme.fontSize.body,
  bodySm: theme.fontSize.bodySm,
  caption: theme.fontSize.caption,
};

// Les titres utilisent le serif d'affichage ; le texte, le sans.
const isHeading = (v: Variant) => v === 'display' || v === 'h1' || v === 'h2' || v === 'h3';

export function Typo({
  variant = 'body',
  color = theme.colors.bone,
  center,
  serif,
  style,
  ...rest
}: TypoProps) {
  const useSerif = serif ?? isHeading(variant);
  return (
    <Text
      style={[
        {
          fontFamily: useSerif ? fonts.serif : fonts.sans,
          fontSize: sizeFor[variant],
          color,
          fontWeight: isHeading(variant) ? '700' : '400',
        },
        center && styles.center,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
