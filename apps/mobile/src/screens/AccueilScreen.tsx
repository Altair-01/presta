import { grille, useMiseEnPage } from '../lib/miseEnPage';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, ScrollView, TextInput, Pressable, StyleSheet } from 'react-native';
import {
  Screen,
  Typo,
  Icone,
  Logo,
  Button,
  Chip,
  Chargement,
  BoutonIcone,
  CartePrestataire,
  ChoixJour,
  ChoixRegion,
  libelleJour,
  aujourdhui,
} from '../components';
import { mise, radius, size, spacing, typeScale, useTheme } from '../theme';
import { useCatalogue, chercherMetiers } from '../lib/catalogue';
import { useRecherche } from '../lib/recherche';
import { useNotifications } from '../lib/notifications';
import { useRegions, useRegionChoisie, nomRegion } from '../lib/regions';
import { useSession } from '../lib/useSession';
import { useNav } from '../navigation/hooks';
import { t } from '../lib/langue';
import { useCoinFenetre } from '../../modules/coin-fenetre';

/** « Événementiel & mariage » → « Événementiel », pour les tuiles. */
const court = (label: string) => label.split(/\s*[&,]\s*/)[0];

function EnTeteSection({ titre, onToutVoir }: { titre: string; onToutVoir?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.enteteSection}>
      <Typo niveau="title3" accessibilityRole="header">
        {titre}
      </Typo>
      {onToutVoir ? (
        <Pressable onPress={onToutVoir} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Tout voir : {titre}', { titre: titre })}>
          <Typo niveau="subheadline" couleur={c.laitonTexte}>
            {t('Tout voir')}</Typo>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Accueil : la recherche est la page. Tout ce qui suit le formulaire quoi /
 * où / quand existe pour y ramener — catégories et prestataires populaires.
 */
export function AccueilScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const coin = useCoinFenetre();
  const { session } = useSession();
  const { nonLues, recharger: rechargerNotifications } = useNotifications();
  useFocusEffect(useCallback(() => rechargerNotifications(), [rechargerNotifications]));
  const { familles } = useCatalogue();
  const regions = useRegions();
  const { region, choisir } = useRegionChoisie();
  const populaires = useRecherche({ region }, 10);

  // De retour sur l'accueil : une fiche a pu changer, une photo être ajoutée.
  const rechargerPopulaires = populaires.recharger;
  useFocusEffect(useCallback(() => rechargerPopulaires(), [rechargerPopulaires]));

  const [terme, setTerme] = useState('');
  const [zone, setZone] = useState('');
  const [jour, setJour] = useState<string | null>(aujourdhui());
  const [choixJour, setChoixJour] = useState(false);
  const [choixRegion, setChoixRegion] = useState(false);

  const suggestions = familles ? (chercherMetiers(familles, terme) ?? []).slice(0, 6) : [];
  const dejaChoisi = suggestions.some((s) => s.metier.label === terme);

  const rechercher = () =>
    navigation.navigate('Resultats', { terme: terme.trim(), zone: zone.trim(), region, jour });

  // Tablette : catégories et prestataires en grilles qui remplissent la largeur,
  // au lieu de carrousels coupés au bord ; la recherche garde une largeur de lecture.
  const mep = useMiseEnPage();
  const utile = mep.largeurContenu('large');
  const tuiles = grille(utile, mise.tuileMin, 6, spacing.sm, familles?.length);
  const vedettes = (populaires.resultats ?? []).slice(0, mep.colonnes * 2);

  return (
    <Screen padded={false} largeur="large">
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        <View style={[styles.barre, coin.gauche > 0 && { paddingLeft: spacing.ecran + coin.gauche }]}>
          <Logo taille={32} />
          <Typo niveau="title3" style={styles.plein}>
            {t('Presta Konnect')}</Typo>
          {session ? (
            <BoutonIcone
              icone="notifications-outline"
              libelle={t('Notifications')}
              badge={nonLues}
              onPress={() => navigation.navigate('Notifications')}
            />
          ) : null}
          <Pressable
            onPress={() => setChoixRegion(true)}
            accessibilityRole="button"
            accessibilityLabel={t('Région : {region}. Changer de région', { region: nomRegion(regions, region) })}
            style={({ pressed }) => [
              styles.ville,
              { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: c.bordure },
            ]}
          >
            <Icone nom="location-outline" taille={15} couleur={c.laitonTexte} />
            <Typo niveau="subheadline" numberOfLines={1} style={styles.region}>
              {nomRegion(regions, region)}
            </Typo>
            <Icone nom="chevron-down" taille={14} couleur={c.texteTertiaire} />
          </Pressable>
        </View>

        <View style={[styles.hero, mep.large && styles.heroTablette]}>
          <Typo niveau="title1" accessibilityRole="header">
            {t('Trouvez le bon prestataire')}</Typo>

          <View style={[styles.recherche, { backgroundColor: c.verre, borderColor: c.bordure }]}>
            <View style={[styles.champ, { backgroundColor: c.fond }]}>
              <Typo niveau="caption2" couleur={c.laitonTexte} style={styles.etiquette}>
                {t('QUE RECHERCHEZ-VOUS ?')}</Typo>
              <TextInput
                value={terme}
                onChangeText={setTerme}
                placeholder={t('Plombier, photographe…')}
                placeholderTextColor={c.texteTertiaire}
                autoCorrect={false}
                returnKeyType="search"
                onSubmitEditing={rechercher}
                accessibilityLabel={t('Que recherchez-vous ?')}
                style={[typeScale.callout, styles.saisie, { color: c.texte }]}
              />
            </View>
            {suggestions.length && !dejaChoisi ? (
              <View style={styles.suggestions}>
                {suggestions.map(({ metier }) => (
                  <Chip key={metier.id} libelle={metier.label} onPress={() => setTerme(metier.label)} />
                ))}
              </View>
            ) : null}
            <View style={styles.ligne}>
              <View style={[styles.champ, styles.plein, { backgroundColor: c.fond }]}>
                <Typo niveau="caption2" couleur={c.laitonTexte} style={styles.etiquette}>
                  {t('OÙ ?')}</Typo>
                <TextInput
                  value={zone}
                  onChangeText={setZone}
                  placeholder={t('Quartier, ville')}
                  placeholderTextColor={c.texteTertiaire}
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={rechercher}
                  accessibilityLabel={t('Où ?')}
                  style={[typeScale.callout, styles.saisie, { color: c.texte }]}
                />
              </View>
              <Pressable
                onPress={() => setChoixJour(true)}
                accessibilityRole="button"
                accessibilityLabel={t('Quand ? {jour}', { jour: libelleJour(jour) })}
                style={[styles.champ, styles.plein, { backgroundColor: c.fond }]}
              >
                <Typo niveau="caption2" couleur={c.laitonTexte} style={styles.etiquette}>
                  {t('QUAND ?')}</Typo>
                <Typo niveau="callout" numberOfLines={1}>
                  {libelleJour(jour)}
                </Typo>
              </Pressable>
            </View>
            <Button label={t('Rechercher')} icone="search" onPress={rechercher} />
          </View>
        </View>

        <View style={styles.section}>
          <EnTeteSection titre={t('Catégories')} onToutVoir={() => navigation.navigate('Familles')} />
          {familles ? (
            <Defile grille={mep.tablette}>
              {familles.map((f) => (
                <Pressable
                  key={f.id}
                  onPress={() => navigation.navigate('Metiers', { familleId: f.id, titre: f.label })}
                  accessibilityRole="button"
                  accessibilityLabel={t('{famille}, {n} métiers', { famille: f.label, n: f.metiers.length })}
                  style={({ pressed }) => [
                    styles.tuile,
                    mep.tablette && { width: tuiles.largeur },
                    { backgroundColor: pressed ? c.surfaceAlt : c.surface },
                  ]}
                >
                  {/* Le nom suffit : pas de pictogramme ni d'initiale encadrée. */}
                  <Typo niveau="subheadline" style={styles.gras} numberOfLines={2}>
                    {court(f.label)}
                  </Typo>
                  <Typo niveau="footnote" ton="secondaire" chiffres>
                    {f.metiers.length > 1
                      ? t('{n} métiers', { n: f.metiers.length })
                      : t('{n} métier', { n: f.metiers.length })}
                  </Typo>
                </Pressable>
              ))}
            </Defile>
          ) : (
            <Chargement />
          )}
        </View>

        <View style={styles.section}>
          <EnTeteSection
            titre={t('Populaires')}
            onToutVoir={populaires.resultats?.length ? () => navigation.navigate('Resultats', { region }) : undefined}
          />
          {populaires.resultats === null && !populaires.erreur ? (
            <Chargement />
          ) : populaires.resultats?.length ? (
            <Defile grille={mep.tablette} ecart={mep.ecart}>
              {(mep.tablette ? vedettes : populaires.resultats).map((p) => (
                <CartePrestataire
                  key={p.id}
                  prestataire={p}
                  largeur={mep.tablette ? mep.largeurCarte ?? utile : 250}
                  onOuvrir={() => navigation.navigate('Fiche', { prestataireId: p.id })}
                  onReserver={() => navigation.navigate('Demande', { prestataireId: p.id })}
                />
              ))}
            </Defile>
          ) : (
            <Typo niveau="subheadline" ton="secondaire" style={styles.marge}>
              {populaires.erreur
                ? t('Prestataires indisponibles. Vérifiez votre connexion.')
                : t('Les premiers prestataires vérifiés arrivent bientôt.')}
            </Typo>
          )}
        </View>
      </ScrollView>

      <ChoixJour visible={choixJour} jour={jour} onChoisir={setJour} onFermer={() => setChoixJour(false)} />
      <ChoixRegion
        visible={choixRegion}
        regions={regions}
        region={region}
        onChoisir={choisir}
        onFermer={() => setChoixRegion(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingBottom: size.sousTabBar, gap: spacing.lg },
  barre: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.sm,
  },
  plein: { flex: 1 },
  ville: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: size.cible,
    paddingHorizontal: 13,
    borderRadius: radius.pilule,
    borderWidth: 1,
  },
  hero: { paddingHorizontal: spacing.ecran, gap: spacing.sm },
  heroTablette: { width: '100%', maxWidth: mise.lecture + 2 * spacing.ecran },
  recherche: { padding: spacing.xs, borderRadius: radius.feuille, borderWidth: 1, gap: 7 },
  champ: { minHeight: 54, paddingHorizontal: 14, paddingVertical: spacing.xs, borderRadius: radius.champ, gap: 2, justifyContent: 'center' },
  etiquette: { fontWeight: '600', letterSpacing: 0.6 },
  saisie: { padding: 0 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: spacing.xxs },
  ligne: { flexDirection: 'row', gap: spacing.xs },
  section: { gap: spacing.sm },
  enteteSection: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.ecran,
  },
  defile: { paddingHorizontal: spacing.ecran, gap: spacing.sm },
  grille: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.ecran },
  tuile: {
    width: 128,
    minHeight: 84,
    padding: spacing.sm,
    borderRadius: radius.carte,
    gap: spacing.xxs,
    justifyContent: 'space-between',
  },
  gras: { fontWeight: '600' },
  region: { maxWidth: 120 },
  marge: { paddingHorizontal: spacing.ecran },
});

/** Rangée défilante sur téléphone ; grille qui passe à la ligne sur tablette. */
function Defile({ grille: enGrille, ecart = spacing.sm, children }: { grille: boolean; ecart?: number; children: React.ReactNode }) {
  return enGrille ? (
    <View style={[styles.grille, { gap: ecart }]}>{children}</View>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.defile}>
      {children}
    </ScrollView>
  );
}
