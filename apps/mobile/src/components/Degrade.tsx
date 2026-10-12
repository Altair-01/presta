import { useId, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';

/**
 * Dégradé de l'action principale, de gauche à droite, posé en fond (position absolue).
 * Il porte lui-même ses coins (`rayon`, pilule par défaut : plafonné à la moitié de la
 * hauteur mesurée) — un `overflow: 'hidden'` sur le parent couperait son ombre sur iOS.
 * Réservé au logo et à l'action principale.
 */
export function FondDegrade({ couleurs, rayon = 999 }: { couleurs?: readonly [string, string]; rayon?: number }) {
  const { c } = useTheme();
  const [debut, fin] = couleurs ?? c.degrade;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  // Rayon égal sur les deux axes : sans lui, SVG plafonne rx et ry chacun à sa moitié
  // (largeur, hauteur) et la pilule devient une ellipse.
  const [hauteur, setHauteur] = useState(0);
  const r = Math.min(rayon, hauteur / 2);
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setHauteur(e.nativeEvent.layout.height)}
    >
      <Defs>
        <LinearGradient id={`d${id}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={debut} />
          <Stop offset="1" stopColor={fin} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" rx={r} ry={r} fill={`url(#d${id})`} />
    </Svg>
  );
}

/**
 * Halo orange diffus en haut à droite de l'accueil (rgba(255,159,67,0.22), ~45 % de la
 * hauteur visible), derrière le contenu.
 */
export function Halo({ style }: { style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`h${id}`} cx="100%" cy="0%" rx="85%" ry="45%" fx="100%" fy="0%">
            <Stop offset="0" stopColor="#FF9F43" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#FF9F43" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#h${id})`} />
      </Svg>
    </View>
  );
}
