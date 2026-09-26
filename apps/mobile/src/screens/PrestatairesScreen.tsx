import { useEffect, useState } from 'react';
import { StyleSheet, FlatList, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Prestataire } from '@presta/types';
import { Screen, Rangee, Etat, Chargement, EnTete } from '../components';
import { spacing } from '../theme';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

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
      .limit(100)
      .then(({ data, error }) => {
        if (error) setErreur(true);
        else setPrestataires(data);
      });
  }, [metierId]);

  return (
    <Screen padded={false}>
      <FlatList
        data={prestataires ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
        ListHeaderComponent={<EnTete titre={titre} />}
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre={t('Liste indisponible')}
              explication={t('Vérifiez votre connexion, puis réessayez.')}
            />
          ) : prestataires === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="shield-checkmark-outline"
              titre={t('Pas encore de prestataire')}
              explication={t('Chaque profil est vérifié par l\'équipe avant d\'être publié. Revenez bientôt.')}
              recours={{ label: t('Voir d’autres métiers'), onPress: () => navigation.goBack() }}
            />
          )
        }
        renderItem={({ item }) => (
          <Rangee
            titre={item.nom_entreprise}
            detail={[item.quartier, item.ville].filter(Boolean).join(' · ') || undefined}
            onPress={() => navigation.navigate('Fiche', { prestataireId: item.id })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, flexGrow: 1 },
});
