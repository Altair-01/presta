import type { ReactNode } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { radius, size, spacing, useTheme } from '../theme';

interface RangeeProps {
  titre: string;
  detail?: string;
  /** Carré laiton à initiale — réservé aux familles du catalogue. */
  initiale?: string;
  /** Élément à gauche (avatar, icône), à la place de l'initiale. */
  avant?: ReactNode;
  /** Valeur alignée à droite (réglages). */
  valeur?: string;
  /** Métier sans prestataire : visible en retrait, non actionnable. */
  enAttente?: boolean;
  onPress?: () => void;
}

export function Rangee({ titre, detail, initiale, avant, valeur, enAttente, onPress }: RangeeProps) {
  const { c } = useTheme();
  const actionnable = !!onPress && !enAttente;

  return (
    <Pressable
      onPress={actionnable ? onPress : undefined}
      disabled={!actionnable}
      accessibilityRole={actionnable ? 'button' : undefined}
      accessibilityLabel={[titre, detail, enAttente ? 'bientôt disponible' : valeur]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.rangee,
        { backgroundColor: pressed && actionnable ? c.surfaceAlt : c.surface },
      ]}
    >
      {initiale ? (
        <View style={[styles.carre, { backgroundColor: c.laiton }]}>
          <Typo niveau="headline" couleur={c.surLaiton}>
            {initiale}
          </Typo>
        </View>
      ) : (
        avant
      )}

      <View style={styles.texte}>
        <Typo niveau="body" ton={enAttente ? 'tertiaire' : 'primaire'}>
          {titre}
        </Typo>
        {detail ? (
          <Typo niveau="footnote" ton="secondaire">
            {detail}
          </Typo>
        ) : null}
      </View>

      {enAttente ? (
        <Typo niveau="footnote" ton="tertiaire">
          bientôt
        </Typo>
      ) : valeur ? (
        <Typo niveau="subheadline" ton="secondaire">
          {valeur}
        </Typo>
      ) : null}
      {actionnable ? <Icone nom="chevron-forward" taille={18} couleur={c.texteTertiaire} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.cible + 12,
    borderRadius: radius.carte,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  carre: {
    width: 40,
    height: 40,
    borderRadius: radius.champ,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texte: { flex: 1, gap: 2 },
});
