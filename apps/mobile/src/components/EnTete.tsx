import type { ReactNode } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

interface EnTeteProps {
  titre: string;
  sousTitre?: string;
  /** Écran racine : grand titre, sans retour. */
  racine?: boolean;
  droite?: ReactNode;
}

export function EnTete({ titre, sousTitre, racine, droite }: EnTeteProps) {
  const { c } = useTheme();
  const navigation = useNavigation();

  return (
    <View style={styles.entete}>
      {!racine || droite ? (
        <View style={styles.barre}>
          {racine ? (
            <View />
          ) : (
            <Pressable
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel={t('Retour')}
              hitSlop={8}
              style={styles.retour}
            >
              <Icone nom="chevron-back" taille={26} couleur={c.texte} />
            </Pressable>
          )}
          {droite}
        </View>
      ) : null}
      <Typo niveau={racine ? 'largeTitle' : 'title1'} accessibilityRole="header">
        {titre}
      </Typo>
      {sousTitre ? (
        <Typo niveau="subheadline" ton="secondaire">
          {sousTitre}
        </Typo>
      ) : null}
    </View>
  );
}

export function BoutonIcone({
  icone,
  libelle,
  onPress,
  badge,
}: {
  icone: Parameters<typeof Icone>[0]['nom'];
  libelle: string;
  onPress: () => void;
  badge?: number;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? t('{libelle}, {badge} non lues', { libelle: libelle, badge: badge }) : libelle}
      style={styles.bouton}
    >
      <Icone nom={icone} taille={24} couleur={c.texte} />
      {badge ? <View style={[styles.point, { backgroundColor: c.cta }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entete: { gap: spacing.xxs, paddingTop: spacing.xs, paddingBottom: spacing.md },
  barre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  retour: {
    width: size.cible,
    height: size.cible,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -spacing.sm,
  },
  bouton: {
    width: size.cible,
    height: size.cible,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
  point: { position: 'absolute', top: 10, right: 10, width: 9, height: 9, borderRadius: 5 },
});
