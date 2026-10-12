import type { ReactNode } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';
import { useCoinFenetre } from '../../modules/coin-fenetre';

interface EnTeteProps {
  titre: string;
  sousTitre?: string;
  /** Écran racine : grand titre, sans retour. */
  racine?: boolean;
  droite?: ReactNode;
  /** Panneau de droite d'une vue à deux panneaux : pas de retour, la liste est à côté. */
  sansRetour?: boolean;
  /** Barre compacte (charte « Orange ») : retour, puis titre 19/800 et sous-titre sur une ligne. */
  compact?: boolean;
}

export function EnTete({ titre, sousTitre, racine, droite, sansRetour, compact }: EnTeteProps) {
  const { c } = useTheme();
  const navigation = useNavigation();
  // Sur iPad, les commandes de fenêtre occupent le coin haut gauche : la barre
  // se décale vers la droite, un grand titre seul descend.
  const coin = useCoinFenetre();
  const avecBarre = !racine || !!droite;

  if (compact) {
    return (
      <View style={[styles.compact, coin.gauche > 0 && { paddingLeft: coin.gauche }]}>
        {sansRetour ? null : (
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('Retour')}
            style={styles.retourCompact}
          >
            <Icone nom="chevron-back" taille={26} couleur={c.texte} />
          </Pressable>
        )}
        <View style={styles.titresCompact}>
          <Typo niveau="title3" accessibilityRole="header" numberOfLines={1}>
            {titre}
          </Typo>
          {sousTitre ? (
            <Typo niveau="footnote" ton="secondaire" numberOfLines={1}>
              {sousTitre}
            </Typo>
          ) : null}
        </View>
        {droite}
      </View>
    );
  }

  return (
    <View style={[styles.entete, !avecBarre && coin.haut > 0 && { paddingTop: spacing.xs + coin.haut }]}>
      {avecBarre ? (
        <View style={[styles.barre, coin.gauche > 0 && { paddingLeft: coin.gauche }]}>
          {racine || sansRetour ? (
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
  compact: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  retourCompact: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  titresCompact: { flex: 1, minWidth: 0 },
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
