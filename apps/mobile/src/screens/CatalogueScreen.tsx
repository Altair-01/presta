import { useState } from 'react';
import { View, StyleSheet, FlatList, TextInput, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, Rangee } from '../components';
import { theme, fonts } from '../theme';
import { useCatalogue, chercherMetiers } from '../lib/catalogue';
import { useSession } from '../lib/useSession';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Catalogue'>;

export function CatalogueScreen({ navigation }: Props) {
  const { familles, erreur, chargement, recharger } = useCatalogue();
  const { session } = useSession();
  const [saisie, setSaisie] = useState('');

  const resultats = familles ? chercherMetiers(familles, saisie) : null;
  const nbMetiers = familles?.reduce((total, f) => total + f.metiers.length, 0) ?? 0;

  return (
    <Screen padded={false}>
      <View style={styles.entete}>
        <View style={styles.enteteHaut}>
          <View style={styles.enteteTexte}>
            <Typo variant="h1" color={theme.colors.bone}>
              Presta
            </Typo>
            <Typo variant="bodySm" color={theme.colors.boneDim} style={styles.sousTitre}>
              {nbMetiers > 0
                ? `${nbMetiers} métiers, prestataires vérifiés`
                : 'Prestataires vérifiés du Sénégal'}
            </Typo>
          </View>
          <Button
            variant="ghost"
            label={session ? 'Déconnexion' : 'Se connecter'}
            onPress={() =>
              session ? supabase.auth.signOut() : navigation.navigate('Auth')
            }
          />
        </View>

        <TextInput
          value={saisie}
          onChangeText={setSaisie}
          placeholder="Chercher un métier (ex : plombier)"
          placeholderTextColor={theme.colors.boneDim}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.recherche}
        />
      </View>

      {chargement ? (
        <View style={styles.centre}>
          <ActivityIndicator color={theme.colors.brassSoft} />
        </View>
      ) : erreur ? (
        <View style={styles.centre}>
          <Typo variant="body" color={theme.colors.boneDim} center>
            Catalogue indisponible pour le moment.
          </Typo>
          <View style={styles.reessayer}>
            <Button label="Réessayer" onPress={recharger} />
          </View>
        </View>
      ) : resultats ? (
        <FlatList
          data={resultats}
          keyExtractor={({ metier }) => metier.id}
          contentContainerStyle={styles.liste}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Typo variant="body" color={theme.colors.boneDim} center style={styles.vide}>
              Aucun métier ne correspond à « {saisie.trim()} ».
            </Typo>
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
          contentContainerStyle={styles.liste}
          keyboardShouldPersistTaps="handled"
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

const styles = StyleSheet.create({
  entete: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.lg },
  enteteHaut: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  enteteTexte: { flex: 1 },
  sousTitre: { marginTop: theme.spacing.xs },
  recherche: {
    marginTop: theme.spacing.lg,
    backgroundColor: theme.colors.indigo800,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
    color: theme.colors.bone,
    fontFamily: fonts.sans,
    fontSize: theme.fontSize.body,
  },
  liste: {
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxxl,
    gap: theme.spacing.sm,
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl },
  reessayer: { marginTop: theme.spacing.lg },
  vide: { marginTop: theme.spacing.xl },
});
