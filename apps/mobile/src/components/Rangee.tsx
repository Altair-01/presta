import type { ReactNode } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { radius, size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

interface RangeeProps {
  titre: string;
  detail?: string;
  /** Losange laiton — réservé aux familles du catalogue. */
  losange?: boolean;
  /** Compteur laiton aligné à droite (nombre de métiers). */
  compteur?: string;
  /** Élément à gauche (avatar, icône), à la place de l'initiale. */
  avant?: ReactNode;
  /** Valeur alignée à droite (réglages). */
  valeur?: string;
  /** Métier sans prestataire : visible en retrait, non actionnable. */
  enAttente?: boolean;
  onPress?: () => void;
}

export function Rangee({ titre, detail, losange, compteur, avant, valeur, enAttente, onPress }: RangeeProps) {
  const { c } = useTheme();
  const actionnable = !!onPress && !enAttente;

  return (
    <Pressable
      onPress={actionnable ? onPress : undefined}
      disabled={!actionnable}
      accessibilityRole={actionnable ? 'button' : undefined}
      accessibilityLabel={[titre, detail, enAttente ? t('bientôt disponible') : valeur ?? compteur]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.rangee,
        { backgroundColor: pressed && actionnable ? c.surfaceAlt : c.surface },
      ]}
    >
      {losange ? <View style={[styles.losange, { backgroundColor: c.laiton }]} /> : avant}

      <View style={styles.texte}>
        <Typo niveau={losange ? 'headline' : 'body'} ton={enAttente ? 'tertiaire' : 'primaire'}>
          {titre}
        </Typo>
        {detail ? (
          <Typo niveau="footnote" ton={losange ? 'tertiaire' : 'secondaire'} numberOfLines={losange ? 1 : undefined}>
            {detail}
          </Typo>
        ) : null}
      </View>

      {enAttente ? (
        <Typo niveau="footnote" ton="tertiaire">
          {t('bientôt')}</Typo>
      ) : compteur ? (
        <Typo niveau="footnote" couleur={c.laitonTexte} chiffres>
          {compteur}
        </Typo>
      ) : valeur ? (
        <Typo niveau="subheadline" ton="secondaire" numberOfLines={1} ellipsizeMode="middle" style={styles.valeur}>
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
  losange: { width: 10, height: 10, borderRadius: 3, transform: [{ rotate: '45deg' }] },
  texte: { flex: 1, gap: 2 },
  // Une valeur longue (adresse e-mail) se tronque au milieu au lieu d'écraser le titre.
  valeur: { flexShrink: 1, maxWidth: '60%' },
});
