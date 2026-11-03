import { useState } from 'react';
import { FlatList, View, ScrollView, Pressable, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Screen,
  Typo,
  Icone,
  EnTete,
  Etat,
  SqueletteCartes,
  Chip,
  CartePrestataire,
  Filtres,
  nbFiltres,
  libelleJour,
  aujourdhui,
} from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useNombreAConfirmer, useRecherche, type Filtres as FiltresRecherche } from '../lib/recherche';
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
  // D1 : rien d'établi ce jour-là, mais des prestataires « à confirmer » : on propose de les montrer.
  const aConfirmer = useNombreAConfirmer(
    { terme, zone, region, jour, ...filtres },
    !!filtres.dispo_seulement && resultats?.length === 0,
  );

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
    nomRegion(regions, region),
    jour ? libelleJour(jour) : null,
    resultats?.length ? resultats.length > 1 ? t('{n} vérifiés', { n: resultats.length }) : t('{n} vérifié', { n: resultats.length }) : null,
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
            <EnTete compact titre={titre} sousTitre={detail || undefined} />
            {/* Filtres en puces (maquette 02) : un critère actif se retire d'un toucher (×). */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filtres}
              contentContainerStyle={styles.rangee}
            >
              {zone ? (
                <Puce libelle={`${zone} ×`} actif onPress={() => navigation.setParams({ zone: '' })} etiquette={t('Retirer le quartier {zone}', { zone })} />
              ) : null}
              <Puce
                libelle={filtres.budget_max ? `${t('Budget')} ×` : t('Budget')}
                actif={!!filtres.budget_max}
                onPress={() => (filtres.budget_max ? appliquer({ ...filtres, budget_max: undefined }) : setFeuille(true))}
              />
              <Puce
                libelle={filtres.note_min ? `${t('Note 4+')} ×` : t('Note 4+')}
                actif={!!filtres.note_min}
                onPress={() => appliquer({ ...filtres, note_min: filtres.note_min ? undefined : 4 })}
              />
              {jour ? (
                <Puce
                  libelle={filtres.dispo_seulement ? `${t('Disponibles')} ×` : t('Disponibles')}
                  actif={!!filtres.dispo_seulement}
                  onPress={() => appliquer({ ...filtres, dispo_seulement: !filtres.dispo_seulement || undefined })}
                />
              ) : null}
              <Pressable
                onPress={() => setFeuille(true)}
                accessibilityRole="button"
                accessibilityLabel={actifs ? t('Filtres, {actifs} actifs', { actifs: actifs }) : t('Filtres')}
                style={({ pressed }) => [styles.puce, { backgroundColor: c.surfaceAlt }, pressed && styles.presse]}
              >
                <Icone nom="options-outline" taille={16} couleur={c.texte} />
                <Typo niveau="subheadline" style={styles.gras}>{t('Filtres')}</Typo>
                {actifs ? (
                  <View style={[styles.pastille, { backgroundColor: c.cta }]}>
                    <Typo niveau="caption2" couleur={c.surCta} chiffres>
                      {actifs}
                    </Typo>
                  </View>
                ) : null}
              </Pressable>
            </ScrollView>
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
            <SqueletteCartes />
          ) : aConfirmer > 0 ? (
            <View style={styles.vide}>
              <Etat
                icone="calendar-outline"
                titre={t('Aucune disponibilité confirmée ce jour-là')}
                explication={
                  aConfirmer > 1
                    ? t('{n} prestataires n’ont pas publié leurs horaires : la date est à confirmer avec eux.', { n: aConfirmer })
                    : t('Un prestataire n’a pas publié ses horaires : la date est à confirmer avec lui.')
                }
                action={{
                  label: t('Voir aussi les dates à confirmer'),
                  onPress: () => appliquer({ ...filtres, dispo_seulement: undefined }),
                }}
              />
            </View>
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

/** Puce de filtre : crème au repos, brune une fois active (le « × » dit qu'elle se retire). */
function Puce({ libelle, actif, onPress, etiquette }: { libelle: string; actif?: boolean; onPress: () => void; etiquette?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiquette ?? libelle.replace(' ×', '')}
      accessibilityState={{ selected: !!actif }}
      hitSlop={{ top: 3, bottom: 3 }}
      style={({ pressed }) => [styles.puce, { backgroundColor: actif ? c.texte : c.surfaceAlt }, pressed && styles.presse]}
    >
      <Typo niveau="subheadline" couleur={actif ? c.fond : c.texte} style={styles.gras}>
        {libelle}
      </Typo>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filtres: { marginHorizontal: -spacing.ecran, marginBottom: spacing.md },
  rangee: { paddingHorizontal: spacing.ecran, gap: spacing.xs },
  puce: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pilule,
  },
  presse: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  gras: { fontWeight: '700' },
  pastille: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxxl, flexGrow: 1 },
  vide: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
});
