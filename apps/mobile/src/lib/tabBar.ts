import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size } from '../theme';

/** Écart de la tab bar flottante au bas de l'écran : 20, ou la zone sûre si elle est plus haute. */
export function useBasTabBar() {
  return Math.max(useSafeAreaInsets().bottom, 20);
}

/**
 * Marge basse d'un contenu qui passe sous la tab bar : la barre, son écart au bas de l'écran
 * et 14 d'air. Une constante (104) supposait la barre à 20 du bas ; sur un Android à barre de
 * navigation, elle monte d'autant et recouvrait la fin du contenu (« Se déconnecter », 04/11/2026).
 */
export function useMargeSousTabBar() {
  return size.tabBar + useBasTabBar() + 14;
}
