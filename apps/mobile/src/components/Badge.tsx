import { View, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { radius, spacing, useTheme } from '../theme';
import { locale, t } from '../lib/langue';

/**
 * Badge vérifié : un seul objet, trois tailles (pastille sur photo, pilule
 * sous le nom, bandeau sur la fiche). Toujours fond jaune soleil plein (rôle `laiton`),
 * coche et texte bruns — jamais du texte coloré seul, qui passerait pour un libellé.
 */
export function BadgeVerifie({
  taille = 'pilule',
  depuis,
}: {
  taille?: 'pastille' | 'pilule' | 'bandeau';
  depuis?: string | null;
}) {
  const { c } = useTheme();

  if (taille === 'pastille') {
    return (
      <View
        style={[styles.pastille, { backgroundColor: c.laiton }]}
        accessibilityLabel={t('Prestataire vérifié')}
      >
        <Icone nom="checkmark" taille={14} couleur={c.surLaiton} />
      </View>
    );
  }

  if (taille === 'bandeau') {
    return (
      <View style={[styles.bandeau, { borderColor: c.laiton }]}>
        <View style={[styles.pastille, { backgroundColor: c.laiton }]}>
          <Icone nom="checkmark" taille={14} couleur={c.surLaiton} />
        </View>
        <View style={styles.plein}>
          <Typo niveau="headline">{t('Profil vérifié par l’équipe')}</Typo>
          <Typo niveau="footnote" ton="secondaire">
            {depuis
              ? t('Identité et réalisations contrôlées · vérifié le {date}', { date: new Date(depuis).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) })
              : t('Identité et réalisations contrôlées')}
          </Typo>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.pilule, { backgroundColor: c.laiton }]}>
      <Icone nom="checkmark" taille={12} couleur={c.surLaiton} />
      <Typo niveau="caption2" couleur={c.surLaiton} style={styles.gras}>
        {t('Vérifié')}</Typo>
    </View>
  );
}

/**
 * Pastille sélectionnable (filtres, heures, durées, quartiers) : pilule de 38, fond crème
 * au repos ; active, fond brun et texte crème — le changement de fond suffit à la lire.
 */
export function Chip({
  libelle,
  actif,
  onPress,
  desactive,
}: {
  libelle: string;
  actif?: boolean;
  onPress?: () => void;
  desactive?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="button"
      accessibilityState={{ selected: !!actif, disabled: !!desactive }}
      style={[
        styles.chip,
        {
          backgroundColor: actif ? c.texte : c.surfaceAlt,
          opacity: desactive ? 0.4 : 1,
        },
      ]}
    >
      <Typo niveau="subheadline" couleur={actif ? c.fond : c.texte} chiffres style={styles.gras}>
        {libelle}
      </Typo>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  gras: { fontWeight: '700' },
  pastille: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pilule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    alignSelf: 'flex-start',
    borderRadius: radius.pilule,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
  },
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.carte,
    padding: spacing.md,
  },
  chip: {
    minHeight: 38,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: radius.pilule,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
