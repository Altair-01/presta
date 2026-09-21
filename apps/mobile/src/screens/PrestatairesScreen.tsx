import { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Prestataire } from '@presta/types';
import { Screen, Typo, Button, Rangee } from '../components';
import { theme } from '../theme';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Prestataires'>;

export function PrestatairesScreen({ route, navigation }: Props) {
  const { metierId, titre } = route.params;
  const [prestataires, setPrestataires] = useState<Prestataire[] | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    supabase
      .from('prestataires')
      .select('*')
      .eq('category_id', metierId)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setErreur(true);
        else setPrestataires(data);
      });
  }, [metierId]);

  return (
    <Screen padded={false}>
      <View style={styles.entete}>
        <Button variant="ghost" label="‹ Retour" onPress={() => navigation.goBack()} />
        <Typo variant="h1" color={theme.colors.bone} style={styles.titre}>
          {titre}
        </Typo>
      </View>

      {erreur ? (
        <View style={styles.centre}>
          <Typo variant="body" color={theme.colors.boneDim} center>
            Liste indisponible pour le moment.
          </Typo>
        </View>
      ) : prestataires === null ? (
        <View style={styles.centre}>
          <ActivityIndicator color={theme.colors.brassSoft} />
        </View>
      ) : (
        <FlatList
          data={prestataires}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.liste}
          ListEmptyComponent={
            <View style={styles.centre}>
              <Typo variant="body" color={theme.colors.bone} center>
                Pas encore de prestataire pour ce métier.
              </Typo>
              <Typo variant="bodySm" color={theme.colors.boneDim} center style={styles.vide}>
                Nous vérifions chaque profil avant de le publier. Reviens bientôt.
              </Typo>
            </View>
          }
          renderItem={({ item }) => (
            <Rangee
              titre={item.nom_entreprise}
              detail={[item.quartier, item.ville].filter(Boolean).join(' · ') || undefined}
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
    flexGrow: 1,
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl },
  vide: { marginTop: theme.spacing.sm },
});
