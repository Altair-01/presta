import { useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, EnTete, Chargement, Etat, Rangee } from '../components';
import { spacing } from '../theme';
import { useDossiersAExaminer } from '../lib/verification';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Verifications'>;

/** Côté équipe : les dossiers envoyés, du plus ancien au plus récent. */
export function ExamenVerificationsScreen({ navigation }: Props) {
  const { dossiers, recharger } = useDossiersAExaminer();
  useFocusEffect(useCallback(() => recharger(), [recharger]));

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre="Dossiers à examiner" sousTitre="Premier arrivé, premier examiné" />
        {dossiers === null ? (
          <Chargement />
        ) : dossiers.length === 0 ? (
          <Etat
            icone="shield-checkmark-outline"
            titre="Rien à examiner"
            explication="Les dossiers envoyés par les prestataires apparaîtront ici."
          />
        ) : (
          <View style={styles.liste}>
            {dossiers.map((d) => (
              <Rangee
                key={d.prestataire_id}
                titre={d.nom_entreprise}
                detail={[d.categorie, d.ville].filter(Boolean).join(' · ')}
                valeur={new Date(d.soumise_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                onPress={() => navigation.navigate('ExamenVerification', { prestataireId: d.prestataire_id })}
              />
            ))}
          </View>
        )}
        {dossiers?.length ? (
          <Typo niveau="footnote" ton="tertiaire">
            {dossiers.length} dossier{dossiers.length > 1 ? 's' : ''} en attente
          </Typo>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  liste: { gap: spacing.xs },
});
