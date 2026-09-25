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
};

/** Pastille de statut : fond, bordure et mot — jamais la couleur seule. */
export function PastilleStatut({ statut }: { statut: StatutReservation }) {
  const { c } = useTheme();
  const s = c.statuts[statut];
  return (
    <View style={[styles.pastille, { backgroundColor: s.fond, borderColor: s.bordure }]}>
      <Typo niveau="caption1" couleur={s.texte}>
        {libellesStatut[statut]}
      </Typo>
    </View>
  );
}

/** Filet vertical de 4 px sur le bord de la carte, doublant la pastille. */
export function FiletStatut({ statut }: { statut: StatutReservation }) {
  const { c } = useTheme();
  return <View style={[styles.filet, { backgroundColor: c.statuts[statut].bordure }]} />;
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
