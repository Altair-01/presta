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

  const titre = terme || 'Prestataires';
  // « à Thiès », « au Sénégal » : le lieu se dit, il ne se colle pas au nom.
  const ou = zone ? `à ${zone}` : region ? `à ${nomRegion(regions, region)}` : 'au Sénégal';
  const detail = [
    resultats?.length ? `${resultats.length} vérifié${resultats.length > 1 ? 's' : ''}` : null,
    zone || nomRegion(regions, region),
    jour ? libelleJour(jour) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen padded={false}>
      <FlatList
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
              accessibilityLabel={actifs ? `Filtres, ${actifs} actifs` : 'Filtres'}
              style={({ pressed }) => [
                styles.bouton,
                { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: actifs ? c.laiton : c.bordure },
              ]}
            >
              <Icone nom="options-outline" taille={18} couleur={actifs ? c.laitonTexte : c.texte} />
              <Typo niveau="subheadline">Filtres</Typo>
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
              titre="La recherche n’a pas abouti"
              explication="Un incident de connexion. Vos critères sont conservés."
              action={{ label: 'Relancer la recherche', onPress: recharger }}
            />
          ) : resultats === null ? (
            <Chargement />
          ) : (
            <View style={styles.vide}>
              <Etat
                icone="search-outline"
                titre={
                  actifs
                    ? 'Aucun résultat avec ces filtres'
                    : terme
                      ? `Aucun « ${terme} » ${ou}`
                      : `Aucun prestataire ${ou}`
                }
                explication={
                  actifs
                    ? 'Aucun profil ne passe vos filtres. Élargissez le budget ou la note.'
                    : zone || region
                      ? 'Élargissez la zone, ou essayez un métier proche.'
                      : 'Chaque profil est vérifié par l’équipe avant d’être publié. Essayez un métier proche.'
                }
              />
              <View style={styles.chips}>
                {zone ? (
                  <Chip
                    libelle={`Toute la région de ${nomRegion(regions, region)}`}
                    onPress={() => navigation.setParams({ zone: '' })}
                  />
                ) : null}
                {actifs ? (
                  <Chip libelle="Retirer les filtres" onPress={() => appliquer({})} />
                ) : null}
                {region ? (
                  <Chip libelle="Tout le Sénégal" onPress={() => navigation.setParams({ region: null, zone: '' })} />
                ) : null}
                <Chip libelle="Voir les catégories" onPress={() => navigation.navigate('Familles')} />
              </View>
            </View>
          )
        }
        renderItem={({ item }) => (
          <CartePrestataire
            prestataire={item}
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
