import { Animated, Pressable, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { FondDegrade } from './Degrade';
import { radius, size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';
import { useAppui } from '../lib/mouvement';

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
  /** Barre où le bouton partage une largeur fixe : marges réduites, libellé qui rapetisse au besoin. */
  serre?: boolean;
}

/**
 * Bouton 50 px, pilule. Le primaire porte le dégradé orange de la charte, libellé brun
 * 19/700 (en blanc, 2,1:1 : illisible), ombre orangée ; appuyé, opacité 0,9 et échelle
 * 0,98 en 90 ms (`useAppui` : rien si l'on réduit les animations). Le dégradé est réservé au logo et à l'action principale de l'écran.
 */
export function Button({
  label,
  onPress,
  variante = 'primaire',
  icone,
  loading,
  disabled,
  compact,
  serre,
}: ButtonProps) {
  const { c } = useTheme();
  const inactif = disabled || loading;
  // Seul le primaire s'enfonce (comme avant) ; les autres ne changent que de fond ou d'opacité.
  const appui = useAppui();
  const enfonce = variante === 'primaire';

  const fond = (presse: boolean) => {
    if (variante === 'primaire') return c.cta;
    if (variante === 'secondaire') return presse ? c.surfaceAlt : c.surface;
    return 'transparent';
  };
  const texte =
    variante === 'primaire'
      ? c.surCta
      : variante === 'destructif'
        ? c.erreur
        : variante === 'discret'
          ? c.lien
          : c.texte;

  return (
    <Animated.View style={[enfonce && appui.transformation, compact && styles.cadreCompact, serre && styles.cadreSerre]}>
    <Pressable
      onPress={onPress}
      onPressIn={enfonce ? appui.onPressIn : undefined}
      onPressOut={enfonce ? appui.onPressOut : undefined}
      disabled={inactif}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactif, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        compact && variante === 'discret' && styles.lien,
        serre && styles.serre,
        { backgroundColor: variante === 'primaire' ? 'transparent' : fond(pressed) },
        variante === 'primaire' && [styles.primaire, { shadowColor: c.cta }],
        variante === 'primaire' && pressed && styles.presse,
        variante === 'secondaire' && { borderWidth: 1, borderColor: c.bordure },
        variante === 'destructif' && { borderWidth: 1, borderColor: c.erreur },
        disabled && !loading && { opacity: 0.4 },
      ]}
    >
      {variante === 'primaire' ? <FondDegrade /> : null}
      <View style={[styles.contenu, serre && styles.contenuSerre]}>
        {loading ? (
          <ActivityIndicator size="small" color={texte} />
        ) : icone ? (
          <Icone nom={icone} taille={18} couleur={texte} />
        ) : null}
        {/* `serre` : le bouton partage une barre de largeur fixe ; plutôt que d'être tronqué,
            le libellé rapetisse un peu (jusqu'à 70 %). Ailleurs, il garde sa taille et passe à la ligne. */}
        <Typo
          niveau="headline"
          couleur={texte}
          numberOfLines={serre ? 1 : undefined}
          adjustsFontSizeToFit={serre}
          minimumFontScale={0.7}
          style={[styles.libelle, variante === 'primaire' && !compact ? styles.libellePrimaire : undefined]}
        >
          {loading ? t('Patientez…') : label}
        </Typo>
      </View>
    </Pressable>
    </Animated.View>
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
  // Un lien compact n'a ni fond ni bordure : son texte s'aligne sur celui du bloc (28/10/2026).
  lien: { paddingHorizontal: 0 },
  serre: { paddingHorizontal: spacing.md, width: '100%' },
  // Largeur imposée au contenu : le libellé sait à quelle taille se réduire.
  contenuSerre: { width: '100%', justifyContent: 'center', overflow: 'hidden' },
  primaire: {
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  presse: { opacity: 0.9 },
  cadreCompact: { alignSelf: 'flex-start' },
  cadreSerre: { width: '100%' },
  libellePrimaire: { fontSize: 19, lineHeight: 23 },
  contenu: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  libelle: { flexShrink: 1 },
});
