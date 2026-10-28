import { View, StyleSheet } from 'react-native';
import type { StatutReservation } from '@presta/types';
import { Typo } from './Typo';
import { radius, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';

export const libellesStatut: Record<StatutReservation, string> = {
  en_attente: t('En attente'),
  confirmee: t('Confirmée'),
  refusee: t('Refusée'),
  annulee: t('Annulée'),
  terminee: t('Terminée'),
  expiree: t('Expirée'),
};

/**
 * Couleurs d'un statut ; un statut que cette version ne connaît pas (ajouté côté serveur
 * plus tard, comme « expirée ») prend celles d'« annulée » au lieu de faire tomber l'écran
 * (27/10/2026). Même règle que les types de notification inconnus.
 */
function couleursDe(statuts: ReturnType<typeof useTheme>['c']['statuts'], statut: string) {
  return statuts[statut as StatutReservation] ?? statuts.annulee;
}

/** Pastille de statut : fond, bordure et mot — jamais la couleur seule. */
export function PastilleStatut({ statut }: { statut: StatutReservation }) {
  const { c } = useTheme();
  const s = couleursDe(c.statuts, statut);
  return (
    <View style={[styles.pastille, { backgroundColor: s.fond, borderColor: s.bordure }]}>
      <Typo niveau="caption1" couleur={s.texte}>
        {libellesStatut[statut] ?? t('Close')}
      </Typo>
    </View>
  );
}

/** Filet vertical de 4 px sur le bord de la carte, doublant la pastille. */
export function FiletStatut({ statut }: { statut: StatutReservation }) {
  const { c } = useTheme();
  return <View style={[styles.filet, { backgroundColor: couleursDe(c.statuts, statut).bordure }]} />;
}

const styles = StyleSheet.create({
  pastille: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pilule,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  filet: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
});
