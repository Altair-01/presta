import { grille, useMiseEnPage } from '../lib/miseEnPage';
import { useCallback } from 'react';
import { View, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, EnTete, Chargement, Etat, EtatEchec, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useMaFiche } from '../lib/prestataire';
import { usePrestations, prixAffiche, dureeAffichee, LIBELLES_MECANIQUE, LIBELLES_FORME } from '../lib/prestations';
import type { RootStackParamList } from '../navigation/types';
import { t, tc } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'MesPrestations'>;

/**
 * Ce que le prestataire propose. Une fiche peut porter plusieurs prestations,
 * chacune avec son prix, sa durée et sa façon d'être réservée.
 */
export function MesPrestationsScreen({ navigation }: Props) {
  const mep = useMiseEnPage();
  const largeurCase = grille(mep.largeurContenu('large'), 320, 3, spacing.sm).largeur;
  const { c } = useTheme();
  const { fiche, erreur: erreurFiche, recharger: rechargerFiche } = useMaFiche();
  const { prestations, echec, recharger } = usePrestations(fiche?.id);

  // Au retour de l'édition, la liste doit refléter ce qui vient d'être enregistré.
  useFocusEffect(useCallback(() => recharger(), [recharger]));

  if (echec || (erreurFiche && fiche === undefined)) {
    return (
      <Screen>
        <EnTete titre={t('Mes prestations')} />
        <EtatEchec onReessayer={() => { rechargerFiche(); recharger(); }} />
      </Screen>
    );
  }
  if (fiche === undefined || (fiche && prestations === undefined)) {
    return (
      <Screen>
        <EnTete titre={t('Mes prestations')} />
        <Chargement />
      </Screen>
    );
  }

  if (!fiche) {
    return (
      <Screen>
        <EnTete titre={t('Mes prestations')} />
        <Etat
          icone="briefcase-outline"
          titre={t('Créez d’abord votre fiche')}
          explication={t('Vos prestations s’y rattachent : votre métier décide de ce qui vous est proposé par défaut.')}
          action={{ label: t('Créer ma fiche'), onPress: () => navigation.navigate('MaFiche') }}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false} largeur={mep.tablette ? 'large' : 'lecture'}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Mes prestations')} sousTitre={t('Ce que vos clients peuvent réserver')} />

        {prestations?.length ? (
          // Tablette : les prestations en grille (deux ou trois colonnes selon la largeur).
          <View style={[styles.liste, mep.tablette && styles.grille]}>
            {prestations.map((p) => {
              // « Sur devis » figure déjà dans le prix : inutile de le répéter.
              const details = [
                p.mecanique !== 'devis' ? LIBELLES_MECANIQUE[p.mecanique] : null,
                LIBELLES_FORME[p.forme],
                dureeAffichee(p.duree_minutes),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('Modifier {titre}', { titre: p.titre })}
                  onPress={() => navigation.navigate('Prestation', { prestationId: p.id })}
                  style={({ pressed }) => [
                    styles.carte,
                    mep.tablette && { width: largeurCase },
                    { backgroundColor: pressed ? c.surfaceAlt : c.surface, opacity: p.actif ? 1 : 0.6 },
                  ]}
                >
                  <View style={styles.plein}>
                    <Typo niveau="headline">{tc(p.titre)}</Typo>
                    <Typo niveau="subheadline" ton="laiton" chiffres>
                      {prixAffiche(p)}
                    </Typo>
                    <Typo niveau="footnote" ton="tertiaire">
                      {p.actif ? details : t('Masquée · {details}', { details })}
                    </Typo>
                  </View>
                  <Icone nom="chevron-forward" taille={18} couleur={c.texteTertiaire} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Etat
            icone="pricetags-outline"
            titre={t('Aucune prestation pour l’instant')}
            explication={t('Ajoutez ce que vous proposez : les clients verront le prix, la durée et pourront vous réserver.')}
          />
        )}

        <Button
          label={t('Ajouter une prestation')}
          variante="secondaire"
          onPress={() => navigation.navigate('Prestation', {})}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  liste: { gap: spacing.xs },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  carte: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.md },
  plein: { flex: 1, gap: 2 },
});
