import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { Logo } from './Logo';

/**
 * Recouvre l'application quand elle quitte le premier plan, pour que
 * l'aperçu du sélecteur d'applications ne montre ni messages, ni adresses,
 * ni pièces d'identité.
 *
 * iOS prend sa capture à l'état `inactive` ; Android, lui, prévient par
 * `blur` quand la liste des applications s'ouvre. Pas de FLAG_SECURE : il
 * interdirait aussi les captures d'écran, que les personnes utilisent pour
 * garder une trace d'un échange.
 */
export function CacheApercu() {
  const { c } = useTheme();
  const [masque, setMasque] = useState(false);

  useEffect(() => {
    const abonnements = [
      AppState.addEventListener('change', (etat) => setMasque(etat !== 'active')),
      ...(Platform.OS === 'android'
        ? [
            AppState.addEventListener('blur', () => setMasque(true)),
            AppState.addEventListener('focus', () => setMasque(false)),
          ]
        : []),
    ];
    return () => abonnements.forEach((a) => a.remove());
  }, []);

  if (!masque) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.cache, { backgroundColor: c.fond }]} pointerEvents="none">
      <Logo taille={72} />
    </View>
  );
}

const styles = StyleSheet.create({
  cache: { alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
});
