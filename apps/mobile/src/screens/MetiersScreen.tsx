import { View, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, Rangee } from '../components';
import { theme } from '../theme';
import { useCatalogue } from '../lib/catalogue';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Metiers'>;

export function MetiersScreen({ route, navigation }: Props) {
  const { familleId, titre } = route.params;
  const { familles, erreur, chargement } = useCatalogue();
  const famille = familles?.find((f) => f.id === familleId);

  return (
    <Screen padded={false}>
      <View style={styles.entete}>
        <Button variant="ghost" label="‹ Catalogue" onPress={() => navigation.goBack()} />
        <Typo variant="h1" color={theme.colors.bone} style={styles.titre}>
          {titre}
        </Typo>
        {famille ? (
          <Typo variant="bodySm" color={theme.colors.boneDim}>
            {famille.metiers.length} métiers
          </Typo>
        ) : null}
      </View>

      {chargement ? (
        <View style={styles.centre}>
          <ActivityIndicator color={theme.colors.brassSoft} />
        </View>
      ) : erreur || !famille ? (
        <View style={styles.centre}>
          <Typo variant="body" color={theme.colors.boneDim} center>
            Cette famille de métiers est indisponible.
          </Typo>
        </View>
      ) : (
        <FlatList
          data={famille.metiers}
          keyExtractor={(metier) => metier.id}
          contentContainerStyle={styles.liste}
          renderItem={({ item }) => (
            <Rangee
              titre={item.label}
              detail={
                item.nbPrestataires > 0
                  ? `${item.nbPrestataires} prestataire${item.nbPrestataires > 1 ? 's' : ''}`
                  : undefined
              }
              enAttente={item.nbPrestataires === 0}
              onPress={() =>
                navigation.navigate('Prestataires', { metierId: item.id, titre: item.label })
              }
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  entete: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.sm },
  titre: { marginTop: theme.spacing.md },
  liste: {
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxxl,
    gap: theme.spacing.sm,
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl },
});
