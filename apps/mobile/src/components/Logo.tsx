import { View, StyleSheet } from 'react-native';
import { useTheme } from '../theme';

/**
 * La marque : un « p » géométrique, barre crème et disque laiton.
 *
 * Dessiné avec deux vues plutôt qu'importé en image — c'est de la géométrie
 * pure, elle reste nette à toutes les tailles et suit la palette du thème.
 * Les proportions viennent du document d'identité, sur une grille de 32.
 */
export function Logo({ taille = 32 }: { taille?: number }) {
  const { c } = useTheme();
  const u = taille / 32;

  return (
    <View style={{ width: taille, height: taille }} accessibilityElementsHidden>
      <View
        style={[
          styles.barre,
          {
            left: 8 * u,
            top: 6 * u,
            width: 6 * u,
            height: 20 * u,
            borderRadius: 3 * u,
            backgroundColor: c.texte,
          },
        ]}
      />
      <View
        style={[
          styles.disque,
          {
            left: 10 * u,
            top: 6 * u,
            width: 14 * u,
            height: 14 * u,
            borderRadius: 7 * u,
            backgroundColor: c.laiton,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  barre: { position: 'absolute' },
  disque: { position: 'absolute' },
});
