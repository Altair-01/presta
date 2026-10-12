import { Pressable, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { radius, size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

type Variante = 'primaire' | 'secondaire' | 'discret' | 'destructif';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variante?: Variante;
  icone?: NomIcone;
  loading?: boolean;
  disabled?: boolean;
  /** Largeur du contenu au lieu de la pleine largeur. */
  compact?: boolean;
}

/**
 * Bouton 50 px, pilule. Le primaire est l'unique élément de couleur d'action (émeraude) de l'écran :
 * sur les écrans racine, où l'onglet actif porte déjà la couleur d'action, on utilise le
 * secondaire.
 */
export function Button({
  label,
  onPress,
  variante = 'primaire',
  icone,
  loading,
  disabled,
  compact,
}: ButtonProps) {
  const { c } = useTheme();
  const inactif = disabled || loading;

  const fond = (presse: boolean) => {
    if (variante === 'primaire') return presse ? c.ctaPresse : c.cta;
    if (variante === 'secondaire') return presse ? c.surfaceAlt : c.surface;
    return 'transparent';
  };
  const texte =
    variante === 'primaire'
      ? c.surCta
      : variante === 'destructif'
        ? c.erreur
        : variante === 'discret'
          ? c.laitonTexte
          : c.texte;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactif}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactif, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: fond(pressed) },
        variante === 'secondaire' && { borderWidth: 1, borderColor: c.bordure },
        variante === 'destructif' && { borderWidth: 1, borderColor: c.erreur },
        disabled && !loading && { opacity: 0.4 },
      ]}
    >
      <View style={styles.contenu}>
        {loading ? (
          <ActivityIndicator size="small" color={texte} />
        ) : icone ? (
          <Icone nom={icone} taille={18} couleur={texte} />
        ) : null}
        <Typo niveau="headline" couleur={texte}>
          {loading ? t('Patientez…') : label}
        </Typo>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: size.bouton,
    borderRadius: radius.pilule,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { alignSelf: 'flex-start', minHeight: size.cible, paddingHorizontal: spacing.md },
  contenu: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
