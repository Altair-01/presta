import { useState } from 'react';
import { StyleSheet, FlatList, View } from 'react-native';
import { Screen, Rangee, Champ, Etat, Chargement, Typo, EnTete } from '../components';
import { spacing } from '../theme';
import { useCatalogue, chercherMetiers } from '../lib/catalogue';
import { useNav } from '../navigation/hooks';
import { t } from '../lib/langue';

/** Toutes les familles de métiers, avec recherche à plat sur les 72 métiers. */
export function FamillesScreen() {
  const navigation = useNav();
  const { familles, erreur, chargement, recharger } = useCatalogue();
  const [saisie, setSaisie] = useState('');

  const resultats = familles ? chercherMetiers(familles, saisie) : null;
  const nbMetiers = familles?.reduce((total, f) => total + f.metiers.length, 0) ?? 0;

  const entete = (
    <View style={styles.entete}>
      <EnTete titre={t('Catégories')} />
      <Champ
        pilule
        icone="search"
        value={saisie}
        onChangeText={setSaisie}
        placeholder={nbMetiers > 0 ? t('Chercher parmi {nbMetiers} métiers', { nbMetiers: nbMetiers }) : t('Chercher un métier')}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={t('Chercher un métier')}
      />
      {!resultats && familles ? (
        <Typo niveau="footnote" ton="tertiaire" style={styles.section}>
          {t('FAMILLES DE MÉTIERS')}</Typo>
      ) : null}
    </View>
  );

  if (chargement || erreur) {
    return (
      <Screen>
        {entete}
        {chargement ? (
          <Chargement />
        ) : (
          <Etat
            icone="cloud-offline-outline"
            titre={t('Catalogue indisponible')}
            explication={t('Vérifiez votre connexion, puis réessayez.')}
            action={{ label: t('Réessayer'), onPress: recharger }}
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
              titre={t('Aucun métier trouvé')}
              explication={t('Rien ne correspond à « {saisie} ». Essayez un terme plus court.', { saisie: saisie.trim() })}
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
              detail={item.metiers.slice(0, 3).map((m) => m.label.split(' / ')[0]).join(', ')}
              compteur={String(item.metiers.length)}
              losange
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
  entete: { gap: spacing.md, marginBottom: spacing.xs },
  section: { letterSpacing: 0.8, fontWeight: '600', marginTop: spacing.xs },
  liste: {
    paddingHorizontal: spacing.ecran,
    paddingBottom: spacing.xxxl,
    gap: 0,
  },
});
