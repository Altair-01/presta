import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import type { JourCalendrier } from '@presta/types';
import { radius, spacing, useTheme } from '../theme';
import { useProchainsJours } from '../lib/calendrier';
import { locale, t } from '../lib/langue';
import { Typo } from './Typo';

const LIBELLES: Record<JourCalendrier['etat'], () => string> = {
  libre: () => t('Libre'),
  pris: () => t('Complet'),
  ferme: () => t('Fermé'),
  passe: () => t('Passé'),
};

/**
 * Les deux prochaines semaines d'un prestataire, jour par jour : libre,
 * complet ou fermé — en mot autant qu'en couleur. Un jour libre ouvre la
 * demande sur cette date.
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
  const libres = jours.filter((j) => j.etat === 'libre').length;

  return (
    <View style={styles.section}>
      <Typo niveau="title3">{t('Prochaines dates')}</Typo>
      <Typo niveau="footnote" ton="secondaire">
        {libres > 1
          ? t('{n} jours libres sur les deux prochaines semaines.', { n: libres })
          : libres === 1
            ? t('Un jour libre sur les deux prochaines semaines.')
          : t('Aucun jour libre sur les deux prochaines semaines : écrivez au prestataire.')}
        {libres && onChoisir ? ` ${t('Touchez un jour libre pour faire votre demande à cette date.')}` : ''}
      </Typo>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={!enColonne && styles.defilement} contentContainerStyle={[styles.jours, enColonne && styles.joursColonne]}>
        {jours.map((j) => {
          const couleurs = c.jours[j.etat === 'libre' ? 'libre' : j.etat === 'pris' ? 'pris' : 'passe'];
          const d = new Date(`${j.jour}T00:00:00`);
          const libelle = LIBELLES[j.etat]();
          const actif = j.etat === 'libre' && !!onChoisir;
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
                { backgroundColor: pressed ? c.surfaceAlt : couleurs.fond, borderColor: couleurs.bordure },
              ]}
            >
              <Typo niveau="caption1" style={{ color: couleurs.texte }}>
                {d.toLocaleDateString(locale(), { weekday: 'short' })}
              </Typo>
              <Typo
                niveau="title3"
                chiffres
                style={[{ color: couleurs.texte }, j.etat === 'pris' && { textDecorationLine: 'line-through' }]}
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
                style={{ color: j.etat === 'libre' ? c.succes : j.etat === 'pris' ? c.erreur : couleurs.texte, fontWeight: '700' }}
              >
                {actif ? `${libelle} ›` : libelle}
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
    width: 64,
    minHeight: 76,
    borderRadius: radius.champ,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
});
