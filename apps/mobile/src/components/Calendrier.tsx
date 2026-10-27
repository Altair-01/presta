import { View, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import type { ReactNode } from 'react';
import { etatAffiche } from '@presta/schemas';
import type { JourCalendrier } from '@presta/types';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { radius, size, spacing, useTheme } from '../theme';
import { iso } from '../lib/calendrier';
import { locale, t } from '../lib/langue';

// Noms des jours et des mois dans la langue de l'interface, lundi en premier.
const ENTETES = Array.from({ length: 7 }, (_, i) =>
  new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' }).toUpperCase(),
);
const MOIS = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'long' }));
const LIBELLES = { libre: t('libre'), a_confirmer: t('à confirmer'), pris: t('déjà réservé'), ferme: t('fermé'), passe: t('passé') };

interface CalendrierProps {
  annee: number;
  mois: number;
  jours: Record<string, JourCalendrier> | null;
  /** Date choisie, ou début de période. */
  debut: string | null;
  /** Fin de période (mode plusieurs jours). */
  fin?: string | null;
  onChoisir: (jour: string) => void;
  onMois: (decalage: -1 | 1) => void;
  /** Mode prestataire : tous les jours futurs sont sélectionnables. */
  toutSelectionnable?: boolean;
  /** Simple choix de date, sans états de disponibilité : pas de légende. */
  sansLegende?: boolean;
}

/**
 * Calendrier de disponibilité. Chaque état cumule forme et couleur, jamais la
 * couleur seule : libre = plein, pris = barré, fermé = atténué, passé =
 * pointillé.
 */
export function Calendrier({
  annee,
  mois,
  jours,
  debut,
  fin,
  onChoisir,
  onMois,
  toutSelectionnable,
  sansLegende,
}: CalendrierProps) {
  const { c } = useTheme();
  const premier = new Date(annee, mois, 1);
  const decalage = (premier.getDay() + 6) % 7; // lundi en premier
  const nbJours = new Date(annee, mois + 1, 0).getDate();
  const aujourdHui = iso(new Date());
  const moisCourant = annee === new Date().getFullYear() && mois === new Date().getMonth();

  const cases: (string | null)[] = [
    ...Array<null>(decalage).fill(null),
    ...Array.from({ length: nbJours }, (_, i) => iso(new Date(annee, mois, i + 1))),
  ];

  return (
    <View style={[styles.carte, { backgroundColor: c.surface }]}>
      <View style={styles.entete}>
        <Pressable
          onPress={() => onMois(-1)}
          disabled={moisCourant}
          accessibilityRole="button"
          accessibilityLabel={t('Mois précédent')}
          style={[styles.fleche, moisCourant && { opacity: 0.3 }]}
        >
          <Icone nom="chevron-back" taille={22} couleur={c.texte} />
        </Pressable>
        <Typo niveau="headline">
          {MOIS[mois]} {annee}
        </Typo>
        <Pressable
          onPress={() => onMois(1)}
          accessibilityRole="button"
          accessibilityLabel={t('Mois suivant')}
          style={styles.fleche}
        >
          <Icone nom="chevron-forward" taille={22} couleur={c.texte} />
        </Pressable>
      </View>

      {/* Rangées explicites de sept : une largeur en pourcentage (100 / 7 %) se résolvait mal
          dans une colonne flex (iPad, deux colonnes) et le dimanche passait à la ligne. */}
      <View style={styles.grille}>
        {[
        ...ENTETES.map((e, i) => (
          <View key={`e${i}`} style={styles.cellule}>
            <Typo niveau="caption1" ton="tertiaire">
              {e}
            </Typo>
          </View>
        )),
        ...cases.map((jour, i) => {
          if (!jour) return <View key={`v${i}`} style={styles.cellule} />;
          const info = jours?.[jour];
          // « À confirmer » : libre, mais sans horaires publiés ce jour-là (27/10/2026) ; il se choisit.
          const etat = (info ? etatAffiche(info) : null) ?? (jour < aujourdHui ? 'passe' : 'libre');
          const choisi = jour === debut || jour === fin;
          const dansPeriode = !!(debut && fin && jour > debut && jour < fin);
          const selectionnable = etat === 'libre' || etat === 'a_confirmer' || (toutSelectionnable && etat !== 'passe');
          const s = choisi ? c.jours.choisi : c.jours[etat === 'ferme' ? 'passe' : etat === 'a_confirmer' ? 'libre' : etat];

          return (
            <View key={jour} style={styles.cellule}>
              <Pressable
                onPress={() => onChoisir(jour)}
                disabled={!selectionnable}
                accessibilityRole="button"
                accessibilityState={{ selected: choisi, disabled: !selectionnable }}
                accessibilityLabel={`${Number(jour.slice(8))} ${MOIS[mois]}, ${
                  choisi ? 'choisi' : LIBELLES[etat as keyof typeof LIBELLES]
                }`}
                style={[
                  styles.jour,
                  {
                    backgroundColor: dansPeriode ? c.surfaceHaute : s.fond,
                    borderColor: s.bordure,
                    borderStyle: (etat === 'passe' || etat === 'a_confirmer') && !choisi ? 'dashed' : 'solid',
                    opacity: etat === 'ferme' && !choisi ? 0.45 : 1,
                  },
                ]}
              >
                <Typo
                  niveau="subheadline"
                  couleur={s.texte}
                  chiffres
                  style={
                    etat === 'pris' && !choisi
                      ? { textDecorationLine: 'line-through' }
                      : choisi && { fontWeight: '600' }
                  }
                >
                  {Number(jour.slice(8))}
                </Typo>
              </Pressable>
            </View>
          );
        }),
        ].reduce<ReactNode[][]>((rangees, cellule, i) => {
          if (i % 7 === 0) rangees.push([]);
          rangees[rangees.length - 1].push(cellule);
          return rangees;
        }, []).map((rangee, i) => (
          <View key={`r${i}`} style={styles.rangee}>
            {rangee}
            {Array.from({ length: 7 - rangee.length }, (_, j) => (
              <View key={`f${j}`} style={styles.cellule} />
            ))}
          </View>
        ))}
      </View>

      {jours === null ? (
        <ActivityIndicator color={c.laitonTexte} style={styles.chargement} />
      ) : null}

      {jours !== null && !sansLegende ? (
        <View style={styles.legende}>
          {(['libre', ...(Object.values(jours).some((j) => etatAffiche(j) === 'a_confirmer') ? (['a_confirmer'] as const) : []), 'pris', 'ferme'] as const).map((e) => (
            <View key={e} style={styles.legendeItem}>
              <View
                style={[
                  styles.puce,
                  {
                    backgroundColor: c.jours[e === 'ferme' ? 'passe' : e === 'a_confirmer' ? 'libre' : e].fond,
                    borderColor: c.jours[e === 'ferme' ? 'passe' : e === 'a_confirmer' ? 'libre' : e].bordure,
                    borderStyle: e === 'a_confirmer' ? 'dashed' : 'solid',
                  },
                ]}
              />
              <Typo niveau="caption1" ton="secondaire">
                {LIBELLES[e]}
              </Typo>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: radius.carte, padding: spacing.sm },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fleche: { width: size.cible, height: size.cible, alignItems: 'center', justifyContent: 'center' },
  grille: { marginTop: spacing.xxs },
  rangee: { flexDirection: 'row' },
  cellule: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 3 },
  jour: {
    width: size.cible,
    height: size.cible,
    borderRadius: radius.champ,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chargement: { position: 'absolute', top: '50%', alignSelf: 'center' },
  legende: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs, paddingHorizontal: spacing.xxs },
  legendeItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  puce: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
});
