import { useState } from 'react';
import { StyleSheet, FlatList, View } from 'react-native';
import { Screen, Rangee, Champ, Etat, Chargement, EnTete, BoutonIcone } from '../components';
import { size, spacing } from '../theme';
import { useCatalogue, chercherMetiers } from '../lib/catalogue';
import { useNotifications } from '../lib/notifications';
import { useSession } from '../lib/useSession';
import { useNav } from '../navigation/hooks';

/** Onglet Découvrir : recherche en tête, puis les familles de métiers. */
export function CatalogueScreen() {
  const navigation = useNav();
  const { session } = useSession();
  const { familles, erreur, chargement, recharger } = useCatalogue();
  const { nonLues } = useNotifications();
  const [saisie, setSaisie] = useState('');

  const resultats = familles ? chercherMetiers(familles, saisie) : null;
  const nbMetiers = familles?.reduce((total, f) => total + f.metiers.length, 0) ?? 0;

  const entete = (
    <View style={styles.entete}>
      <EnTete
        racine
        titre="Découvrir"
        sousTitre={nbMetiers > 0 ? `${nbMetiers} métiers, prestataires vérifiés` : undefined}
        droite={
          session ? (
            <BoutonIcone
              icone="notifications-outline"
              libelle="Notifications"
              badge={nonLues}
              onPress={() => navigation.navigate('Notifications')}
            />
          ) : undefined
        }
      />
      <Champ
        icone="search"
        value={saisie}
        onChangeText={setSaisie}
        placeholder="Chercher un métier (ex : plombier)"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Chercher un métier"
      />
    </View>
  );

  if (chargement || erreur) {
    return (
      <Screen sousTabBar>
        {entete}
        {chargement ? (
          <Chargement />
        ) : (
          <Etat
            icone="cloud-offline-outline"
            titre="Catalogue indisponible"
            explication="Vérifiez votre connexion, puis réessayez."
            action={{ label: 'Réessayer', onPress: recharger }}
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      {resultats ? (
        <FlatList
          data={resultats}
          keyExtractor={({ metier }) => metier.id}
          ListHeaderComponent={entete}
          contentContainerStyle={styles.liste}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={Separation}
          ListEmptyComponent={
            <Etat
              icone="search-outline"
              titre="Aucun métier trouvé"
              explication={`Rien ne correspond à « ${saisie.trim()} ». Essayez un terme plus court.`}
            />
          }
          renderItem={({ item }) => (
            <Rangee
              titre={item.metier.label}
              detail={item.famille.label}
              enAttente={item.metier.nbPrestataires === 0}
              onPress={() =>
                navigation.navigate('Prestataires', {
                  metierId: item.metier.id,
                  titre: item.metier.label,
                })
              }
            />
          )}
        />
      ) : (
        <FlatList
          data={familles}
          keyExtractor={(famille) => famille.id}
          ListHeaderComponent={entete}
          contentContainerStyle={styles.liste}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={Separation}
          renderItem={({ item }) => (
            <Rangee
              titre={item.label}
              detail={`${item.metiers.length} métiers`}
              initiale={item.label.charAt(0)}
              onPress={() =>
                navigation.navigate('Metiers', { familleId: item.id, titre: item.label })
              }
            />
          )}
        />
      )}
    </Screen>
  );
}

function Separation() {
  return <View style={{ height: spacing.xs }} />;
}

const styles = StyleSheet.create({
  entete: { marginBottom: spacing.lg },
  liste: {
    paddingHorizontal: spacing.ecran,
    paddingBottom: size.sousTabBar,
    gap: 0,
  },
});
