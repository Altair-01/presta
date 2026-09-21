import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';

/** Navigation vers la pile racine, depuis un onglet comme depuis un écran profond. */
export function useNav() {
  return useNavigation<NativeStackNavigationProp<RootStackParamList>>();
}
