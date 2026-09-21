import { StyleSheet, FlatList, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Rangee, Etat, Chargement, EnTete } from '../components';
import { spacing } from '../theme';
import { useCatalogue } from '../lib/catalogue';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Metiers'>;

/** Second niveau : aucune couleur, le compteur de prestataires hiérarchise. */
export function MetiersScreen({ route, navigation }: Props) {
  const { familleId, titre } = route.params;
  const { familles, erreur, chargement } = useCatalogue();
  const famille = familles?.find((f) => f.id === familleId);

  return (
    <Screen padded={false}>
      <FlatList
        data={famille?.metiers ?? []}
        keyExtractor={(metier) => metier.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
        ListHeaderComponent={
          <EnTete
            titre={titre}
            sousTitre={famille ? `${famille.metiers.length} métiers` : undefined}
          />
        }
        ListEmptyComponent={
          chargement ? (
            <Chargement />
          ) : (
            <Etat
              icone="alert-circle-outline"
              titre="Famille indisponible"
              explication={erreur ?? 'Cette famille de métiers est introuvable.'}
            />
          )
        }
        renderItem={({ item }) => (
          <Rangee
            titre={item.label}
            detail={
              item.nbPrestataires > 0
                ? `${item.nbPrestataires} prestataire${item.nbPrestataires > 1 ? 's' : ''} vérifié${item.nbPrestataires > 1 ? 's' : ''}`
                : undefined
            }
            enAttente={item.nbPrestataires === 0}
            onPress={() =>
              navigation.navigate('Prestataires', { metierId: item.id, titre: item.label })
            }
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl },
});
