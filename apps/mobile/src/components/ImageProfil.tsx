import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Typo } from './Typo';
import { FondDegrade } from './Degrade';
import { useTheme } from '../theme';
import { initiales } from '../lib/format';

/** Photo de profil ronde ; sans photo, les initiales sur fond crème. */
export function PhotoProfil({ url, nom, taille = 88, bordure }: { url: string | null | undefined; nom: string; taille?: number; bordure?: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.photo,
        { width: taille, height: taille, borderRadius: taille / 2, backgroundColor: c.surfaceHaute },
        bordure && { borderWidth: 3, borderColor: c.surface },
      ]}
      accessibilityRole="image"
      accessibilityLabel={url ? `Photo de ${nom}` : undefined}
    >
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <Typo niveau={taille >= 72 ? 'title2' : 'subheadline'} couleur={c.lien} style={styles.initiales}>
          {initiales(nom)}
        </Typo>
      )}
    </View>
  );
}

/** Bannière du profil ; sans image, le dégradé de la charte, adouci. */
export function Banniere({ url, hauteur = 140, style }: { url: string | null | undefined; hauteur?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[styles.banniere, { height: hauteur, backgroundColor: c.surfaceHaute }, style]}>
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.doux]}>
          <FondDegrade rayon={0} couleurs={['#FFE5D6', '#FFCA9E']} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  initiales: { fontWeight: '700' },
  banniere: { overflow: 'hidden', width: '100%' },
  doux: { opacity: 0.9 },
});
