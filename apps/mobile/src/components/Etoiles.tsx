import { View, Pressable, StyleSheet } from 'react-native';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

const LIBELLES = [t('Décevant'), t('Passable'), t('Correct'), t('Très bien'), t('Excellent')];

/** Note en étoiles, en lecture seule ou à choisir. Le mot double la couleur. */
export function Etoiles({
  note,
  taille = 18,
  onChoisir,
}: {
  note: number;
  taille?: number;
  onChoisir?: (note: number) => void;
}) {
  const { c } = useTheme();

  if (!onChoisir) {
    return (
      <View style={styles.ligne} accessible accessibilityLabel={t('{note} sur 5', { note: note })}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Icone
            key={n}
            nom={n <= note ? 'star' : 'star-outline'}
            taille={taille}
            couleur={n <= note ? c.laiton : c.texteDesactive}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.bloc}>
      <View style={styles.ligne} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChoisir(n)}
            accessibilityRole="radio"
            accessibilityState={{ selected: n === note }}
            accessibilityLabel={t('{n} sur 5, {libelle}', { n, libelle: LIBELLES[n - 1] })}
            style={styles.cible}
          >
            <Icone
              nom={n <= note ? 'star' : 'star-outline'}
              taille={34}
              couleur={n <= note ? c.laiton : c.texteDesactive}
            />
          </Pressable>
        ))}
      </View>
      <Typo niveau="subheadline" ton={note ? 'primaire' : 'tertiaire'}>
        {note ? LIBELLES[note - 1] : t('Touchez une étoile')}
      </Typo>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: spacing.xxs, alignItems: 'center' },
  ligne: { flexDirection: 'row', gap: 2, alignItems: 'center' },
  cible: { width: size.cible, height: size.cible, alignItems: 'center', justifyContent: 'center' },
});
