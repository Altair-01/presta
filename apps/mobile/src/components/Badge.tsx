import { View, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { radius, size, spacing, useTheme } from '../theme';
import { locale, t } from '../lib/langue';

/**
 * Badge vérifié : un seul objet, trois tailles (pastille sur photo, pilule
 * sous le nom, bandeau sur la fiche). Toujours fond laiton plein — jamais du
 * texte laiton seul, qui passerait pour un simple libellé.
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
      <Typo niveau="caption1" couleur={c.surLaiton}>
        {t('Vérifié')}</Typo>
    </View>
  );
}

/** Pastille sélectionnable (heures, durées, quartiers). */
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
          backgroundColor: actif ? c.surfaceHaute : c.surface,
          borderColor: actif ? c.laiton : c.bordure,
          opacity: desactive ? 0.4 : 1,
        },
      ]}
    >
      <Typo niveau="subheadline" ton={actif ? 'primaire' : 'secondaire'} chiffres style={actif && { fontWeight: '600' }}>
        {libelle}
      </Typo>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  pastille: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pilule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    alignSelf: 'flex-start',
    borderRadius: radius.pilule,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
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
    minHeight: size.cible - 6,
    minWidth: 64,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
