import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import { etatAffiche, jourChoisissable, type EtatAffiche } from '@presta/schemas';
import { radius, spacing, useTheme } from '../theme';
import { useProchainsJours } from '../lib/calendrier';
import { locale, t } from '../lib/langue';
import { Typo } from './Typo';

const LIBELLES: Record<EtatAffiche, () => string> = {
  libre: () => t('Libre'),
  a_confirmer: () => t('À confirmer'),
  pris: () => t('Complet'),
  ferme: () => t('Fermé'),
  passe: () => t('Passé'),
};

/**
 * Les deux prochaines semaines d'un prestataire, jour par jour : libre,
 * à confirmer, complet ou fermé — en mot autant qu'en couleur. « À confirmer » :
 * libre, mais sans horaires publiés ce jour-là (27/10/2026). Un jour libre ou à
 * confirmer ouvre la demande sur cette date.
 */
export function ProchainesDates({
  prestataireId,
  onChoisir,
  enColonne,
}: {
  prestataireId: string;
  onChoisir?: (jour: string) => void;
  /** Dans une colonne (fiche sur grand écran) : la rangée reste dans la colonne au lieu d'aller d'un bord à l'autre. */
  enColonne?: boolean;
}) {
  const { c } = useTheme();
  const jours = useProchainsJours(prestataireId);
  if (!jours?.length) return null;
  const etats = jours.map((j) => etatAffiche(j) ?? 'passe');
  const libres = etats.filter((e) => e === 'libre').length;
  const aConfirmer = etats.filter((e) => e === 'a_confirmer').length;

  return (
    <View style={styles.section}>
      <Typo niveau="title3">{t('Prochaines dates')}</Typo>
      <Typo niveau="footnote" ton="secondaire">
        {libres > 1
          ? t('{n} jours libres sur les deux prochaines semaines.', { n: libres })
          : libres === 1
            ? t('Un jour libre sur les deux prochaines semaines.')
            : aConfirmer
              ? t('Ce prestataire n’a pas encore publié ses horaires : chaque date est à confirmer avec lui.')
              : t('Aucun jour libre sur les deux prochaines semaines : écrivez au prestataire.')}
        {(libres || aConfirmer) && onChoisir ? ` ${t('Touchez un jour pour faire votre demande à cette date.')}` : ''}
      </Typo>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={!enColonne && styles.defilement} contentContainerStyle={[styles.jours, enColonne && styles.joursColonne]}>
        {jours.map((j, i) => {
          const etat = etats[i];
          const couleurs = c.jours[etat === 'libre' || etat === 'a_confirmer' ? 'libre' : etat === 'pris' ? 'pris' : 'passe'];
          const d = new Date(`${j.jour}T00:00:00`);
          const libelle = LIBELLES[etat]();
          const actif = jourChoisissable(etat) && !!onChoisir;
          return (
            <Pressable
              key={j.jour}
              onPress={actif ? () => onChoisir?.(j.jour) : undefined}
              disabled={!actif}
              accessibilityRole={actif ? 'button' : undefined}
              accessibilityLabel={`${d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}, ${libelle}`}
              accessibilityHint={actif ? t('Ouvre la demande sur cette date') : undefined}
              style={({ pressed }) => [
                styles.jour,
                {
                  backgroundColor: pressed ? c.surfaceAlt : couleurs.fond,
                  borderColor: etat === 'a_confirmer' ? c.texteTertiaire : couleurs.bordure,
                  borderStyle: etat === 'a_confirmer' ? 'dashed' : 'solid',
                },
              ]}
            >
              <Typo niveau="caption1" style={{ color: couleurs.texte }}>
                {d.toLocaleDateString(locale(), { weekday: 'short' })}
              </Typo>
              <Typo
                niveau="title3"
                chiffres
                style={[{ color: couleurs.texte }, etat === 'pris' && { textDecorationLine: 'line-through' }]}
              >
                {d.getDate()}
              </Typo>
              {/* Le mot porte l'état autant que sa couleur (vert « libre », rouge « pris »). */}
              <Typo
                niveau="caption2"
                centre
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ color: etat === 'libre' ? c.succes : etat === 'pris' ? c.erreur : etat === 'a_confirmer' ? c.texteSecondaire : couleurs.texte, fontWeight: '700' }}
              >
                {/* Pas de flèche sur « À confirmer » : le mot ne tiendrait plus dans la case. */}
                {actif && etat === 'libre' ? `${libelle} ›` : libelle}
              </Typo>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs, marginTop: spacing.xs },
  // La rangée va d'un bord à l'autre de l'écran.
  defilement: { marginHorizontal: -spacing.ecran },
  jours: { gap: spacing.xs, paddingHorizontal: spacing.ecran },
  joursColonne: { paddingHorizontal: 0 },
  jour: {
    // 72 : « À confirmer » tient sur une ligne sans descendre sous 11 pt (27/10/2026).
    width: 72,
    paddingHorizontal: 4,
    minHeight: 76,
    borderRadius: radius.champ,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
});
