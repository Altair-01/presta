import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen, Typo, EnTete, Etat, EtatEchec, Chargement, Rangee } from '../components';
import { spacing } from '../theme';
import { useNav } from '../navigation/hooks';
import { mesLitiges, libelleMotifLitige, libelleStatutLitige, type LitigeListe } from '../lib/litiges';
import { dateCourte } from '../lib/format';
import { t } from '../lib/langue';

/** Mes litiges : ceux que j'ai ouverts et ceux ouverts contre moi. */
export function LitigesScreen() {
  const navigation = useNav();
  const [litiges, setLitiges] = useState<LitigeListe[] | null>(null);
  const [echec, setEchec] = useState(false);
  const charger = useCallback(() => {
    setEchec(false);
    mesLitiges().then((liste) => (liste ? setLitiges(liste) : setEchec(true)));
  }, []);
  useFocusEffect(charger);
  return (
    <Screen padded={false}>
      <FlatList
        data={litiges ?? []}
        keyExtractor={(l) => l.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
        ListHeaderComponent={<EnTete titre={t('Mes litiges')} />}
        ListEmptyComponent={
          echec ? (
            <EtatEchec onReessayer={charger} />
          ) : litiges === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="shield-checkmark-outline"
              titre={t('Aucun litige')}
              explication={t('Pour signaler un problème, ouvrez la réservation concernée dans « Réservations ».')}
            />
          )
        }
        renderItem={({ item }) => (
          <Rangee
            titre={`${libelleMotifLitige(item.motif)} · ${item.prestataire}, ${dateCourte(item.date)}`}
            valeur={libelleStatutLitige(item.statut)}
            onPress={() => navigation.navigate('Litige', { litigeId: item.id })}
          />
        )}
        ListFooterComponent={
          litiges?.length ? (
            <Typo niveau="footnote" ton="tertiaire" style={{ marginTop: spacing.sm }}>
              {t('L’équipe Presta Konnect examine chaque litige avec les deux parties.')}
            </Typo>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { padding: spacing.ecran, gap: spacing.xs },
});
