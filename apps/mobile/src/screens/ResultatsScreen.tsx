import { FlatList, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, EnTete, Etat, Chargement, Chip, CartePrestataire, libelleJour, aujourdhui } from '../components';
import { spacing } from '../theme';
import { useRecherche } from '../lib/recherche';
import { useRegions, nomRegion } from '../lib/regions';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Resultats'>;

/** Résultats de la recherche de l'accueil, ou tous les populaires sans critère. */
export function ResultatsScreen({ route, navigation }: Props) {
  const { terme = '', zone = '', region = null, jour = null } = route.params ?? {};
  const { resultats, erreur, recharger } = useRecherche({ terme, zone, region, jour }, 50);
  const regions = useRegions();

  const titre = terme || 'Prestataires';
  // « à Thiès », « au Sénégal » : le lieu se dit, il ne se colle pas au nom.
  const ou = zone ? `à ${zone}` : region ? `à ${nomRegion(regions, region)}` : 'au Sénégal';
  const detail = [
    resultats?.length ? `${resultats.length} vérifié${resultats.length > 1 ? 's' : ''}` : null,
    zone || nomRegion(regions, region),
    jour ? libelleJour(jour) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen padded={false}>
      <FlatList
        data={resultats ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={<EnTete titre={titre} sousTitre={detail || undefined} />}
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre="La recherche n’a pas abouti"
              explication="Un incident de connexion. Vos critères sont conservés."
              action={{ label: 'Relancer la recherche', onPress: recharger }}
            />
          ) : resultats === null ? (
            <Chargement />
          ) : (
            <View style={styles.vide}>
              <Etat
                icone="search-outline"
                titre={terme ? `Aucun « ${terme} » ${ou}` : `Aucun prestataire ${ou}`}
                explication={
                  zone || region
                    ? 'Élargissez la zone, ou essayez un métier proche.'
                    : 'Chaque profil est vérifié par l’équipe avant d’être publié. Essayez un métier proche.'
                }
              />
              <View style={styles.chips}>
                {zone ? (
                  <Chip
                    libelle={`Toute la région de ${nomRegion(regions, region)}`}
                    onPress={() => navigation.setParams({ zone: '' })}
                  />
                ) : null}
                {region ? (
                  <Chip libelle="Tout le Sénégal" onPress={() => navigation.setParams({ region: null, zone: '' })} />
                ) : null}
                <Chip libelle="Voir les catégories" onPress={() => navigation.navigate('Familles')} />
              </View>
            </View>
          )
        }
        renderItem={({ item }) => (
          <CartePrestataire
            prestataire={item}
            aujourdhui={jour === aujourdhui()}
            onOuvrir={() => navigation.navigate('Fiche', { prestataireId: item.id })}
            onReserver={() => navigation.navigate('Demande', { prestataireId: item.id })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxxl, flexGrow: 1 },
  vide: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
});
