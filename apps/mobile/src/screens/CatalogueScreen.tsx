import { useState } from 'react';
import { StyleSheet, FlatList, View } from 'react-native';
import { Screen, Rangee, Champ, Etat, Chargement, Typo, Icone, BoutonIcone } from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { useCatalogue, chercherMetiers } from '../lib/catalogue';
import { useNotifications } from '../lib/notifications';
import { useProfil } from '../lib/profil';
import { useNav } from '../navigation/hooks';

const VILLE = 'Dakar';

function salutation(nomComplet?: string | null) {
  const moment = new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour';
  const prenom = nomComplet?.trim().split(/\s+/)[0];
  return prenom ? `${moment} ${prenom}` : moment;
}

/** Accueil (onglet Découvrir) : salutation, ville, recherche, familles de métiers. */
export function CatalogueScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session, profil } = useProfil();
  const { familles, erreur, chargement, recharger } = useCatalogue();
  const { nonLues } = useNotifications();
  const [saisie, setSaisie] = useState('');

  const resultats = familles ? chercherMetiers(familles, saisie) : null;
  const nbMetiers = familles?.reduce((total, f) => total + f.metiers.length, 0) ?? 0;

  const entete = (
    <View style={styles.entete}>
      <View style={styles.titres}>
        <View style={styles.plein}>
          <Typo niveau="subheadline" ton="secondaire">
            {salutation(profil?.nom_complet)}
          </Typo>
          <Typo niveau="largeTitle" accessibilityRole="header">
            Découvrir
          </Typo>
        </View>
        {session ? (
          <BoutonIcone
            icone="notifications-outline"
            libelle="Notifications"
            badge={nonLues}
            onPress={() => navigation.navigate('Notifications')}
          />
        ) : null}
        <View
          style={[styles.ville, { backgroundColor: c.surface, borderColor: c.bordure }]}
          accessible
          accessibilityLabel={`Ville : ${VILLE}`}
        >
          <Icone nom="location-outline" taille={16} couleur={c.laitonTexte} />
          <Typo niveau="subheadline">{VILLE}</Typo>
        </View>
      </View>
      <Champ
        pilule
        icone="search"
        value={saisie}
        onChangeText={setSaisie}
        placeholder={nbMetiers > 0 ? `Chercher parmi ${nbMetiers} métiers` : 'Chercher un métier'}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Chercher un métier"
      />
      {!resultats && familles ? (
        <Typo niveau="footnote" ton="tertiaire" style={styles.section}>
          FAMILLES DE MÉTIERS
        </Typo>
      ) : null}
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
  entete: { gap: spacing.md, paddingTop: spacing.md, marginBottom: spacing.xs },
  titres: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  plein: { flex: 1, gap: spacing.xxs },
  ville: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: size.cible,
    paddingHorizontal: 14,
    borderRadius: radius.pilule,
    borderWidth: 1,
  },
  section: { letterSpacing: 0.8, fontWeight: '600', marginTop: spacing.xs },
  liste: {
    paddingHorizontal: spacing.ecran,
    paddingBottom: size.sousTabBar,
    gap: 0,
  },
});
