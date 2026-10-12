import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * La marque : un « P » en trois formes sur une grille de 32 (handoff « 2a Orange »,
 * `brand/orange/logo-symbole.svg`) — le fût orange profond, la panse orange, et un
 * soleil jaune là où les deux se croisent. Dessiné en SVG : net à toutes les tailles.
 */
export function Logo({ taille = 32 }: { taille?: number }) {
  // Identifiants propres à chaque logo : deux logos à l'écran ne partagent pas leurs dégradés.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={taille} height={taille} viewBox="0 0 32 32" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <LinearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FF7A3D" />
          <Stop offset="1" stopColor="#F04E2A" />
        </LinearGradient>
        <LinearGradient id={`p${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FF9F43" />
          <Stop offset="1" stopColor="#FF6B3D" />
        </LinearGradient>
        <LinearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFCA57" />
          <Stop offset="1" stopColor="#FFA348" />
        </LinearGradient>
        <ClipPath id={`u${id}`}>
          <Rect x="6" y="4" width="9" height="24" rx="4.5" />
          <Rect x="6" y="4" width="20" height="16" rx="8" />
        </ClipPath>
      </Defs>
      <Rect x="6" y="4" width="9" height="24" rx="4.5" fill={`url(#f${id})`} />
      <Rect x="6" y="4" width="20" height="16" rx="8" fill={`url(#p${id})`} />
      <Circle cx="11.5" cy="10.5" r="7" fill={`url(#s${id})`} clipPath={`url(#u${id})`} />
    </Svg>
  );
}
