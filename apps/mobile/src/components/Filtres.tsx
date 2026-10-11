import { useFeuille } from '../lib/miseEnPage';
import { useState } from 'react';
import { Modal, View, ScrollView, Switch, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { Chip } from './Badge';
import { Button } from './Button';
import { BoutonIcone } from './EnTete';
import { radius, size, spacing, useTheme } from '../theme';
import { fcfa } from '../lib/format';
import type { Filtres as FiltresRecherche } from '../lib/recherche';
import { t } from '../lib/langue';

const BUDGETS = [25000, 50000, 100000, 200000];
const NOTES: { libelle: string; valeur: number | null }[] = [
  { libelle: t('Toutes'), valeur: null },
  { libelle: t('3 et plus'), valeur: 3 },
  { libelle: t('4 et plus'), valeur: 4 },
  { libelle: t('4,5 et plus'), valeur: 4.5 },
];

/** Nombre de critères actifs, pour la pastille du bouton Filtres. */
export function nbFiltres(f: FiltresRecherche): number {
  return [f.budget_max, f.note_min, f.dispo_seulement || null, f.urgence || null].filter(Boolean).length;
}

/**
 * Feuille de filtres : budget, note et disponibilité. Le métier, la zone et la
 * date restent dans la recherche elle-même — ce sont des critères, pas des
 * filtres.
 */
export function Filtres({
  visible,
  filtres,
  jourChoisi,
  onAppliquer,
  onFermer,
}: {
  visible: boolean;
  filtres: FiltresRecherche;
  /** Sans date, « disponibles seulement » n'a rien à filtrer. */
  jourChoisi: boolean;
  onAppliquer: (f: FiltresRecherche) => void;
  onFermer: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const feuille = useFeuille(radius.feuille);
  const [brouillon, setBrouillon] = useState<FiltresRecherche>(filtres);

  // La feuille reprend les filtres en cours à chaque ouverture.
  const [vuA, setVuA] = useState(visible);
  if (visible !== vuA) {
    setVuA(visible);
    if (visible) setBrouillon(filtres);
  }

  const modifier = (c2: Partial<FiltresRecherche>) => setBrouillon((f) => ({ ...f, ...c2 }));

  return (
    <Modal visible={visible} transparent animationType={feuille.animation} onRequestClose={onFermer}>
      <Pressable style={styles.voile} onPress={onFermer} accessibilityLabel={t('Fermer')} />
      <View style={[styles.feuille, feuille.style, { backgroundColor: c.surface, paddingBottom: (feuille.tablette ? 0 : insets.bottom) + spacing.sm }]}>
        <View style={styles.entete}>
          <Typo niveau="title3" style={styles.plein}>
            {t('Filtres')}</Typo>
          <Pressable
            onPress={() => setBrouillon({})}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('Réinitialiser les filtres')}
          >
            <Typo niveau="subheadline" couleur={c.laitonTexte}>
              {t('Réinitialiser')}</Typo>
          </Pressable>
          <BoutonIcone icone="close" libelle={t('Fermer')} onPress={onFermer} />
        </View>

        <ScrollView contentContainerStyle={styles.contenu}>
          <View style={styles.bloc}>
            <Typo niveau="headline">{t('Budget')}</Typo>
            <Typo niveau="footnote" ton="secondaire">
              {t('Tarif indicatif du prestataire, à partir de.')}</Typo>
            <View style={styles.chips}>
              <Chip
                libelle={t('Sans limite')}
                actif={!brouillon.budget_max}
                onPress={() => modifier({ budget_max: undefined })}
              />
              {BUDGETS.map((b) => (
                <Chip
                  key={b}
                  libelle={`≤ ${fcfa(b)}`}
                  actif={brouillon.budget_max === b}
                  onPress={() => modifier({ budget_max: b })}
                />
              ))}
            </View>
          </View>

          <View style={styles.bloc}>
            <Typo niveau="headline">{t('Note minimale')}</Typo>
            <Typo niveau="footnote" ton="secondaire">
              {t('Une note filtre aussi les profils sans avis : les nouveaux prestataires n’apparaissent plus.')}</Typo>
            <View style={styles.chips}>
              {NOTES.map((n) => (
                <Chip
                  key={n.libelle}
                  libelle={n.libelle}
                  actif={(brouillon.note_min ?? null) === n.valeur}
                  onPress={() => modifier({ note_min: n.valeur ?? undefined })}
                />
              ))}
            </View>
          </View>

          <View style={[styles.ligne, { opacity: jourChoisi ? 1 : 0.45 }]}>
            <View style={styles.plein}>
              <Typo niveau="headline">{t('Disponibles seulement')}</Typo>
              <Typo niveau="footnote" ton="secondaire">
                {jourChoisi
                  ? t('Masque les prestataires fermés ou déjà pris à cette date.')
                  : t('Choisissez d’abord une date dans la recherche.')}
              </Typo>
            </View>
            <Switch
              value={!!brouillon.dispo_seulement}
              disabled={!jourChoisi}
              onValueChange={(v) => modifier({ dispo_seulement: v })}
              trackColor={{ true: c.laiton, false: c.surfaceAlt }}
              thumbColor={c.texte}
              accessibilityLabel={t('Disponibles seulement')}
            />
          </View>

          <View style={styles.ligne}>
            <View style={styles.plein}>
              <Typo niveau="headline">{t('C’est urgent')}</Typo>
              <Typo niveau="footnote" ton="secondaire">
                {t('Seulement les prestataires qui interviennent en urgence, dès que possible.')}</Typo>
            </View>
            <Switch
              value={!!brouillon.urgence}
              onValueChange={(v) => modifier({ urgence: v })}
              trackColor={{ true: c.laiton, false: c.surfaceAlt }}
              thumbColor={c.texte}
              accessibilityLabel={t('Urgence')}
            />
          </View>

          <View style={[styles.note, { backgroundColor: c.surfaceAlt }]}>
            <Icone nom="shield-checkmark-outline" taille={18} couleur={c.laitonTexte} />
            <Typo niveau="footnote" ton="secondaire" style={styles.plein}>
              {t('Tous les prestataires affichés sont vérifiés par l’équipe : il n’y a pas de filtre à activer.')}</Typo>
          </View>
        </ScrollView>

        <View style={styles.action}>
          <Button
            label={t('Voir les résultats')}
            onPress={() => {
              onAppliquer(brouillon);
              onFermer();
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Le voile couvre tout l'écran, derrière la feuille (sur tablette, de part et d'autre d'elle aussi).
  voile: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  // Tablette : une feuille de la largeur d'un téléphone, centrée (sans effet sur iPhone, plus étroit).
  feuille: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    marginTop: 'auto',
    maxHeight: '85%',
    borderTopLeftRadius: radius.feuille,
    borderTopRightRadius: radius.feuille,
    paddingTop: spacing.sm,
  },
  entete: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.ecran },
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.lg },
  bloc: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.cible },
  note: { flexDirection: 'row', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.carte },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm },
});
