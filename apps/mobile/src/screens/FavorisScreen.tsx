import { useCallback } from 'react';
import { StyleSheet, FlatList } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, EnTete, Chargement, Etat, EtatEchec, CartePrestataire } from '../components';
import { spacing } from '../theme';
import { useMesFavoris } from '../lib/favoris';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Favoris'>;

/** Les prestataires gardés de côté, du plus récent au plus ancien. */
export function FavorisScreen({ navigation }: Props) {
  const { favoris, echec, recharger } = useMesFavoris();
  // Un favori retiré depuis la fiche disparaît au retour.
  useFocusEffect(useCallback(() => void recharger(), [recharger]));

  return (
    <Screen padded={false}>
      <FlatList
        data={favoris ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.liste}
        ListHeaderComponent={<EnTete titre={t('Mes favoris')} />}
        ListEmptyComponent={
          echec ? (
            <EtatEchec onReessayer={recharger} />
          ) : favoris === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="heart-outline"
              titre={t('Aucun favori')}
              explication={t('Touchez le cœur sur la fiche d’un prestataire pour le retrouver ici.')}
            />
          )
        }
        renderItem={({ item }) => (
          <CartePrestataire
            prestataire={item}
            onOuvrir={() => navigation.navigate('Fiche', { prestataireId: item.id })}
            onReserver={() => navigation.navigate('Demande', { prestataireId: item.id })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md, flexGrow: 1 },
});
