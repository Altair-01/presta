import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { Button } from './Button';
import { spacing, useTheme } from '../theme';

interface EtatProps {
  icone: NomIcone;
  titre: string;
  explication?: string;
  action?: { label: string; onPress: () => void };
  recours?: { label: string; onPress: () => void };
}

/**
 * États vides, d'erreur et système — même anatomie partout : marque, titre,
 * explication, action, recours secondaire. L'action est en secondaire : ces
 * états vivent souvent sur des écrans racine, où le rose appartient à l'onglet.
 */
export function Etat({ icone, titre, explication, action, recours }: EtatProps) {
  const { c } = useTheme();
  return (
    <View style={styles.etat}>
      <View style={[styles.marque, { backgroundColor: c.surface }]}>
        <Icone nom={icone} taille={28} couleur={c.laitonTexte} />
      </View>
      <Typo niveau="title3" centre>
        {titre}
      </Typo>
      {explication ? (
        <Typo niveau="subheadline" ton="secondaire" centre>
          {explication}
        </Typo>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button variante="secondaire" label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
      {recours ? <Button variante="discret" label={recours.label} onPress={recours.onPress} /> : null}
    </View>
  );
}

export function Chargement() {
  const { c } = useTheme();
  return (
    <View style={styles.etat}>
      <ActivityIndicator color={c.laitonTexte} />
    </View>
  );
}

const styles = StyleSheet.create({
  etat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxxl,
  },
  marque: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  action: { alignSelf: 'stretch', marginTop: spacing.md },
});
