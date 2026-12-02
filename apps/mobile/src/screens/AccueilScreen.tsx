import { grille, useMiseEnPage } from '../lib/miseEnPage';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, ScrollView, TextInput, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import {
  Screen,
  Typo,
  Icone,
  Logo,
  Button,
  Chip,
  Chargement,
  SqueletteCartes,
  Halo,
  BoutonIcone,
  CartePrestataire,
  CommentCaMarche,
  ChoixJour,
  ChoixRegion,
  libelleJour,
  aujourdhui,
} from '../components';
import { elevation, mise, radius, size, spacing, typeScale, useTheme } from '../theme';
import { iconeFamille } from '../lib/illustrations';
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
      <Typo niveau="title2" accessibilityRole="header">
        {titre}
      </Typo>
      {onToutVoir ? (
        <Pressable onPress={onToutVoir} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Tout voir : {titre}', { titre: titre })}>
          <Typo niveau="subheadline" couleur={c.lien} style={styles.gras}>
            {t('Tout voir ›')}</Typo>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Accueil : la recherche est la page. Tout ce qui suit le formulaire quoi /
 * où / quand existe pour y ramener — catégories et prestataires populaires.
 * Charte « Orange » (handoff « 2a Orange », écran 01) : halo orange en haut à droite,
 * titre à mot accentué, carte de recherche blanche, tuiles pastel sans compteur.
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
  const rechargerPopulaires = populaires.rafraichir;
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
  // Téléphone : une seule rangée défilante, trois tuiles et demie visibles (la suivante
  // dépasse : on comprend qu'on peut faire défiler). Tablette : grille qui remplit la largeur.
  const tuiles = grille(utile, mise.tuileMin, 6, 10, familles?.length);
  const largeurTuile = mep.tablette ? tuiles.largeur : Math.floor((utile - 3 * 10) / 3.5);
  const vedettes = (populaires.resultats ?? []).slice(0, mep.colonnes * 2);

  // « Comment ça marche » (visiteur seulement) se compose quand la section entre dans l'écran,
  // une seule fois : on compare sa position au défilement, puis on n'écoute plus.
  const hauteurFenetre = useWindowDimensions().height;
  const [etapesVues, setEtapesVues] = useState(false);
  const hautEtapes = useRef<number | null>(null);
  const defilement = useRef(0);
  const verifierEtapes = () => {
    if (hautEtapes.current !== null && defilement.current + hauteurFenetre > hautEtapes.current + 140) setEtapesVues(true);
  };
  const largeurEtape = mep.tablette ? Math.floor((utile - 2 * spacing.ecran - 2 * 10) / 3) : Math.min(264, utile - 2 * spacing.ecran - 36);

  return (
    <Screen padded={false} largeur="large">
      <Halo />
      <ScrollView
        contentContainerStyle={styles.contenu}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={
          session || etapesVues
            ? undefined
            : (e) => {
                defilement.current = e.nativeEvent.contentOffset.y;
                verifierEtapes();
              }
        }
      >
        <View style={[styles.barre, coin.gauche > 0 && { paddingLeft: spacing.ecran + coin.gauche }]}>
          <Logo taille={34} />
          <Typo niveau="title3" style={[styles.plein, styles.marque]}>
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
            hitSlop={4}
            style={({ pressed }) => [styles.ville, { backgroundColor: c.surfaceAlt }, pressed && styles.presse]}
          >
            <Icone nom="location" taille={15} couleur={c.cta} />
            <Typo niveau="subheadline" numberOfLines={1} style={[styles.region, styles.gras]}>
              {nomRegion(regions, region)}
            </Typo>
          </Pressable>
        </View>

        <View style={[styles.hero, mep.large && styles.heroTablette]}>
          <Typo niveau="largeTitle" accessibilityRole="header" style={styles.titre}>
            {t('Le bon prestataire,')}
            {'\n'}
            <Typo niveau="largeTitle" couleur={c.accent} style={styles.titre}>
              {t('près de chez vous')}</Typo>
          </Typo>
        </View>

        <View style={[styles.recherche, mep.large && styles.heroTablette, { backgroundColor: c.surface, shadowColor: c.ombre }, elevation.eleve]}>
          <View style={[styles.champ, { backgroundColor: c.surfaceAlt }]}>
            <Icone nom="search" taille={18} couleur={c.texteSecondaire} />
            <TextInput
              value={terme}
              onChangeText={setTerme}
              placeholder={t('Plombier, photographe…')}
              placeholderTextColor={c.texteSecondaire}
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={rechercher}
              accessibilityLabel={t('Que recherchez-vous ?')}
              style={[typeScale.subheadline, styles.saisie, { color: c.texte }]}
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
            <View style={[styles.champ, styles.plein, { backgroundColor: c.surfaceAlt }]}>
              <Icone nom="location" taille={16} couleur={c.cta} />
              <TextInput
                value={zone}
                onChangeText={setZone}
                placeholder={t('Quartier')}
                placeholderTextColor={c.texteSecondaire}
                autoCorrect={false}
                returnKeyType="search"
                onSubmitEditing={rechercher}
                accessibilityLabel={t('Où ?')}
                style={[typeScale.subheadline, styles.saisie, { color: c.texte }]}
              />
            </View>
            <Pressable
              onPress={() => setChoixJour(true)}
              accessibilityRole="button"
              accessibilityLabel={t('Quand ? {jour}', { jour: libelleJour(jour) })}
              style={({ pressed }) => [styles.champ, styles.plein, { backgroundColor: c.surfaceAlt }, pressed && styles.presse]}
            >
              <Icone nom="calendar-outline" taille={16} couleur={c.cta} />
              <Typo niveau="subheadline" numberOfLines={1} style={styles.plein}>
                {libelleJour(jour)}
              </Typo>
            </Pressable>
          </View>
          <Button label={t('Rechercher')} onPress={rechercher} />
        </View>

        <View style={styles.section}>
          <EnTeteSection titre={t('Catégories')} onToutVoir={() => navigation.navigate('Familles')} />
          {familles ? (
            <Defile grille={mep.tablette} ecart={10}>
              {familles.map((f, i) => (
                <Pressable
                  key={f.id}
                  onPress={() => navigation.navigate('Metiers', { familleId: f.id, titre: f.label })}
                  accessibilityRole="button"
                  accessibilityLabel={f.label}
                  style={({ pressed }) => [
                    styles.tuile,
                    { width: largeurTuile, backgroundColor: c.tuiles[i % c.tuiles.length] },
                    pressed && styles.presse,
                  ]}
                >
                  {/* Emplacement de l'illustration de la famille (icône en attendant). */}
                  <View style={styles.visuel}>
                    <Icone nom={iconeFamille(f.slug)} taille={30} couleur={c.cta} />
                  </View>
                  {/* Jamais de mot coupé ni de « … » : un seul mot tient sur une ligne et rapetisse
                      au besoin ; plusieurs mots passent sur deux lignes. */}
                  <Typo
                    niveau="subheadline"
                    style={styles.nomTuile}
                    numberOfLines={court(f.label).includes(' ') ? 2 : 1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    centre
                  >
                    {court(f.label)}
                  </Typo>
                </Pressable>
              ))}
            </Defile>
          ) : (
            <Chargement />
          )}
        </View>

        {session ? null : (
          <View
            style={styles.section}
            onLayout={(e) => {
              hautEtapes.current = e.nativeEvent.layout.y;
              verifierEtapes();
            }}
          >
            <EnTeteSection titre={t('Comment ça marche')} />
            <Defile grille={mep.tablette} ecart={10}>
              <CommentCaMarche joue={etapesVues} largeur={largeurEtape} />
            </Defile>
          </View>
        )}

        <View style={styles.section}>
          <EnTeteSection
            titre={t('Populaires')}
            onToutVoir={populaires.resultats?.length ? () => navigation.navigate('Resultats', { region }) : undefined}
          />
          {populaires.resultats === null && !populaires.erreur ? (
            <SqueletteCartes nombre={1} />
          ) : populaires.resultats?.length ? (
            <Defile grille={mep.tablette} ecart={mep.ecart}>
              {(mep.tablette ? vedettes : populaires.resultats).map((p) => (
                <CartePrestataire
                  key={p.id}
                  prestataire={p}
                  largeur={mep.tablette ? mep.largeurCarte ?? utile : Math.min(340, utile - 2 * spacing.ecran - 28)}
                  onOuvrir={() => navigation.navigate('Fiche', { prestataireId: p.id })}
                  onReserver={() => navigation.navigate('Demande', { prestataireId: p.id })}
                />
              ))}
            </Defile>
          ) : (
            <View style={[styles.vide, { backgroundColor: c.tuiles[0] }]}>
              <Typo niveau="callout" style={styles.plein}>
                {populaires.erreur
                  ? t('Prestataires indisponibles. Vérifiez votre connexion.')
                  : t('Les premiers prestataires vérifiés arrivent bientôt.')}
              </Typo>
              {/* Emplacement de l'illustration « boutique » (icône en attendant). */}
              <Icone nom={populaires.erreur ? 'cloud-offline-outline' : 'storefront-outline'} taille={34} couleur={c.cta} />
            </View>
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
    gap: 10,
    paddingHorizontal: spacing.ecran,
    paddingTop: 14,
  },
  marque: { letterSpacing: -0.4 },
  plein: { flex: 1 },
  ville: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    minWidth: size.cible,
    paddingHorizontal: 14,
    borderRadius: radius.pilule,
  },
  presse: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  hero: { paddingHorizontal: spacing.ecran },
  titre: { fontSize: 25, lineHeight: 27, letterSpacing: -0.7 },
  heroTablette: { width: '100%', maxWidth: mise.lecture + 2 * spacing.ecran },
  recherche: { marginHorizontal: spacing.md, padding: spacing.sm, borderRadius: radius.feuille, gap: spacing.xs },
  champ: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.champ,
  },
  saisie: { flex: 1, padding: 0 },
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
  tuile: { minHeight: 116, paddingTop: 8, paddingHorizontal: 8, paddingBottom: 10, borderRadius: radius.carte, gap: 6 },
  visuel: { height: 56, alignItems: 'center', justifyContent: 'center' },
  nomTuile: { fontWeight: '700' },
  gras: { fontWeight: '600' },
  region: { maxWidth: 120 },
  vide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 76,
    marginHorizontal: spacing.ecran,
    paddingHorizontal: spacing.md,
    borderRadius: radius.carte,
  },
});

/** Rangée défilante sur téléphone ; grille qui passe à la ligne sur tablette. */
function Defile({ grille: enGrille, ecart = spacing.sm, children }: { grille: boolean; ecart?: number; children: React.ReactNode }) {
  return enGrille ? (
    <View style={[styles.grille, { gap: ecart }]}>{children}</View>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.defile, { gap: ecart }]}>
      {children}
    </ScrollView>
  );
}
