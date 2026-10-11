import { useState } from 'react';
import { FlatList, View, Pressable, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Screen,
  Typo,
  Icone,
  EnTete,
  Etat,
  Chargement,
  Chip,
  CartePrestataire,
  Filtres,
  nbFiltres,
  libelleJour,
  aujourdhui,
} from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { useRecherche, type Filtres as FiltresRecherche } from '../lib/recherche';
import { useRegions, nomRegion } from '../lib/regions';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';
import { useMiseEnPage } from '../lib/miseEnPage';

type Props = NativeStackScreenProps<RootStackParamList, 'Resultats'>;

/** Résultats de la recherche de l'accueil, ou tous les populaires sans critère. */
export function ResultatsScreen({ route, navigation }: Props) {
  const { terme = '', zone = '', region = null, jour = null, ...filtres } = route.params ?? {};
  const { resultats, erreur, recharger } = useRecherche({ terme, zone, region, jour, ...filtres }, 50);
  const regions = useRegions();
  const { c } = useTheme();
  const [feuille, setFeuille] = useState(false);
  const actifs = nbFiltres(filtres);

  const appliquer = (f: FiltresRecherche) =>
    navigation.setParams({
      budget_max: f.budget_max,
      note_min: f.note_min,
      dispo_seulement: f.dispo_seulement,
      urgence: f.urgence,
    });

  const titre = terme || t('Prestataires');
  // « à Thiès », « au Sénégal » : le lieu se dit, il ne se colle pas au nom.
  const ou = zone
    ? t('à {lieu}', { lieu: zone })
    : region
      ? t('à {lieu}', { lieu: nomRegion(regions, region) })
      : t('au Sénégal');
  const detail = [
    resultats?.length ? resultats.length > 1 ? t('{n} vérifiés', { n: resultats.length }) : t('{n} vérifié', { n: resultats.length }) : null,
    zone || nomRegion(regions, region),
    jour ? libelleJour(jour) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const { colonnes, largeurCarte, ecart } = useMiseEnPage();
  return (
    <Screen padded={false} largeur="large">
      <FlatList
        // Tablette : les cartes en colonnes (une seule sur téléphone). La clé change avec le
        // nombre de colonnes : FlatList ne sait pas en changer sans être recréée.
        key={`colonnes-${colonnes}`}
        numColumns={colonnes}
        columnWrapperStyle={colonnes > 1 ? { gap: ecart } : undefined}
        data={resultats ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListHeaderComponent={
          <View>
            <EnTete titre={titre} sousTitre={detail || undefined} />
            <Pressable
              onPress={() => setFeuille(true)}
              accessibilityRole="button"
              accessibilityLabel={actifs ? t('Filtres, {actifs} actifs', { actifs: actifs }) : t('Filtres')}
              style={({ pressed }) => [
                styles.bouton,
                { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: actifs ? c.laiton : c.bordure },
              ]}
            >
              <Icone nom="options-outline" taille={18} couleur={actifs ? c.laitonTexte : c.texte} />
              <Typo niveau="subheadline">{t('Filtres')}</Typo>
              {actifs ? (
                <View style={[styles.pastille, { backgroundColor: c.laiton }]}>
                  <Typo niveau="caption2" couleur={c.surLaiton} chiffres>
                    {actifs}
                  </Typo>
                </View>
              ) : null}
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre={t('La recherche n’a pas abouti')}
              explication={t('Un incident de connexion. Vos critères sont conservés.')}
              action={{ label: t('Relancer la recherche'), onPress: recharger }}
            />
          ) : resultats === null ? (
            <Chargement />
          ) : (
            <View style={styles.vide}>
              <Etat
                icone="search-outline"
                titre={
                  actifs
                    ? t('Aucun résultat avec ces filtres')
                    : terme
                      ? t('Aucun « {terme} » {ou}', { terme, ou })
                      : t('Aucun prestataire {ou}', { ou })
                }
                explication={
                  actifs
                    ? t('Aucun profil ne passe vos filtres. Élargissez le budget ou la note.')
                    : zone || region
                      ? t('Élargissez la zone, ou essayez un métier proche.')
                      : t('Chaque profil est vérifié par l’équipe avant d’être publié. Essayez un métier proche.')
                }
              />
              <View style={styles.chips}>
                {zone ? (
                  <Chip
                    libelle={t('Toute la région de {region}', { region: nomRegion(regions, region) })}
                    onPress={() => navigation.setParams({ zone: '' })}
                  />
                ) : null}
                {actifs ? (
                  <Chip libelle={t('Retirer les filtres')} onPress={() => appliquer({})} />
                ) : null}
                {region ? (
                  <Chip libelle={t('Tout le Sénégal')} onPress={() => navigation.setParams({ region: null, zone: '' })} />
                ) : null}
                <Chip libelle={t('Voir les catégories')} onPress={() => navigation.navigate('Familles')} />
              </View>
            </View>
          )
        }
        renderItem={({ item }) => (
          <CartePrestataire
            prestataire={item}
            largeur={largeurCarte}
            aujourdhui={jour === aujourdhui()}
            onOuvrir={() => navigation.navigate('Fiche', { prestataireId: item.id })}
            onReserver={() => navigation.navigate('Demande', { prestataireId: item.id })}
          />
        )}
      />

      <Filtres
        visible={feuille}
        filtres={filtres}
        jourChoisi={!!jour}
        onAppliquer={appliquer}
        onFermer={() => setFeuille(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bouton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: size.cible,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.pilule,
    borderWidth: 1,
  },
  pastille: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxxl, flexGrow: 1 },
  vide: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
});
