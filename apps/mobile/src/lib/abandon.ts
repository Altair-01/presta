import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { t } from './langue';

/**
 * Ne pas perdre une saisie par un geste de retour (bouton, geste iOS, touche
 * Android) : tant que `modifie`, quitter l'écran demande confirmation.
 * `sortir()` quitte sans question, après un enregistrement réussi.
 */
export function useConfirmerAbandon(modifie: boolean) {
  const navigation = useNavigation();
  const [sortie, setSortie] = useState<(() => void) | null>(null);
  usePreventRemove(modifie && !sortie, ({ data }) => {
    Alert.alert(t('Quitter sans enregistrer ?'), t('Vos modifications seront perdues.'), [
      { text: t('Continuer la saisie'), style: 'cancel' },
      { text: t('Quitter'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  // Après le rendu qui lève la garde : l'action part sans confirmation.
  useEffect(() => {
    sortie?.();
  }, [sortie]);
  return useCallback((action?: () => void) => setSortie(() => action ?? (() => navigation.goBack())), [navigation]);
}

/** Une saisie comparée à son point de départ, construit avec les mêmes clés dans le même ordre. */
export function memeSaisie(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
