import { View, StyleSheet, Pressable } from 'react-native';
import { Typo } from './Typo';
import { theme } from '../theme';

interface RangeeProps {
  titre: string;
  detail?: string;
  /** Carré laiton à initiale — réservé aux familles (premier niveau). */
  initiale?: string;
  /** Métier sans prestataire : visible mais en retrait. */
  enAttente?: boolean;
  onPress?: () => void;
}

export function Rangee({ titre, detail, initiale, enAttente, onPress }: RangeeProps) {
  return (
    <Pressable
      onPress={enAttente ? undefined : onPress}
      disabled={enAttente}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${titre}, ${detail}` : titre}
      style={({ pressed }) => [
        styles.rangee,
        pressed && !enAttente && styles.pressee,
        enAttente && styles.enAttente,
      ]}
    >
      {initiale ? (
        <View style={styles.carre}>
          <Typo variant="h3" color={theme.colors.indigo900} serif>
            {initiale}
          </Typo>
        </View>
      ) : null}

      <View style={styles.texte}>
        <Typo variant="body" color={theme.colors.bone}>
          {titre}
        </Typo>
        {detail ? (
          <Typo variant="caption" color={theme.colors.boneDim} style={styles.detail}>
            {detail}
          </Typo>
        ) : null}
      </View>

      {enAttente ? (
        <Typo variant="caption" color={theme.colors.boneDim}>
          bientôt
        </Typo>
      ) : (
        <Typo variant="h3" color={theme.colors.boneDim}>
          ›
        </Typo>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.line,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
  },
  pressee: { borderColor: theme.colors.brass, opacity: 0.9 },
  enAttente: { opacity: 0.45 },
  carre: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.brassSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texte: { flex: 1 },
  detail: { marginTop: 2 },
});
