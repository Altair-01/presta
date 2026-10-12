import { View, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { radius, size, spacing, useTheme } from '../theme';

interface SegmentProps<T extends string> {
  options: { valeur: T; libelle: string }[];
  valeur: T;
  onChange: (valeur: T) => void;
}

/** Contrôle segmenté : la sélection se lit par le fond, pas par la couleur d'action. */
export function Segment<T extends string>({ options, valeur, onChange }: SegmentProps<T>) {
  const { c } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: c.surface }]} accessibilityRole="tablist">
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <Pressable
            key={o.valeur}
            onPress={() => onChange(o.valeur)}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
            style={[styles.option, actif && { backgroundColor: c.surfaceHaute, borderColor: c.bordure }]}
          >
            <Typo niveau="subheadline" ton={actif ? 'primaire' : 'secondaire'} style={actif && { fontWeight: '600' }}>
              {o.libelle}
            </Typo>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: radius.champ, padding: 3, gap: 3 },
  option: {
    flex: 1,
    minHeight: size.cible - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.champ - 3,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.xs,
  },
});
