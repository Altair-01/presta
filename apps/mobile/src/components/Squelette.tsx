import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { t } from '../lib/langue';
import { useMouvementReduit } from '../lib/mouvement';

/** Pulsation commune à tous les blocs d'un même squelette ; immobile si le mouvement est réduit. */
function usePulsation() {
  const reduit = useMouvementReduit();
  const [opacite] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduit) {
      opacite.setValue(1);
      return;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(opacite, { toValue: 0.5, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(opacite, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [reduit, opacite]);
  return opacite;
}

/**
 * Place des cartes de prestataires pendant leur chargement, aux dimensions de
 * `CartePrestataire` : les résultats arrivent sans que l'écran saute.
 */
export function SqueletteCartes({ nombre = 3, largeur }: { nombre?: number; largeur?: number }) {
  const { c } = useTheme();
  const opacite = usePulsation();
  const bloc = { backgroundColor: c.surfaceAlt };
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('Chargement…')}
      style={[styles.liste, { opacity: opacite }]}
    >
      {Array.from({ length: nombre }, (_, i) => (
        <View key={i} style={[styles.carte, { backgroundColor: c.surface }, largeur ? { width: largeur } : undefined]}>
          <View style={[styles.photo, bloc]} />
          <View style={styles.corps}>
            <View style={[styles.ligne, styles.court, bloc]} />
            <View style={[styles.ligne, styles.titre, bloc]} />
            <View style={[styles.ligne, styles.moyen, bloc]} />
            <View style={[styles.ligne, styles.bas, bloc]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  liste: { gap: spacing.sm },
  carte: { flexDirection: 'row', gap: spacing.sm, padding: 10, borderRadius: 24 },
  photo: { width: 104, height: 120, borderRadius: 18 },
  corps: { flex: 1, gap: spacing.xs, paddingVertical: 4 },
  ligne: { height: 12, borderRadius: 6 },
  court: { width: '35%' },
  titre: { width: '80%', height: 16 },
  moyen: { width: '60%' },
  bas: { width: '45%', marginTop: 'auto' },
});
