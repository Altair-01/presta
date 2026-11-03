import type { ReactNode } from 'react';
import { StyleSheet, View, ScrollView, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, spacing, useTheme } from '../theme';
import { LARGEUR, useMiseEnPage, type Largeur } from '../lib/miseEnPage';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** Écran racine d'onglet : le contenu passe sous la tab bar flottante. */
  sousTabBar?: boolean;
  /** Sur tablette, largeur maximale du contenu, centré : lecture (défaut) ou large (listes de cartes). */
  largeur?: Largeur;
  /** Le contenu passe sous la barre d'état (photo bord à bord en tête de fiche). */
  pleinEcran?: boolean;
  style?: ViewStyle;
}

/** Couche contenu : opaque, pleine largeur, zone sûre en haut. */
export function Screen({ children, scroll, padded = true, sousTabBar, largeur = 'lecture', pleinEcran, style }: ScreenProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { tablette } = useMiseEnPage();
  const bas = sousTabBar ? size.sousTabBar : spacing.xl;

  // flex: 1 hors défilement, sinon listes et états centrés s'écrasent.
  const inner = (
    <View style={[!scroll && styles.plein, tablette && [styles.centre, { maxWidth: LARGEUR[largeur] }], padded && styles.padded, style]}>
      {children}
    </View>
  );

  return (
    // Les marges sont connues dès ce rendu : une nouvelle SafeAreaView native les
    // appliquait après la première image et faisait descendre le contenu de l'onglet.
    <View style={[styles.plein, {
      backgroundColor: c.fond,
      paddingTop: pleinEcran ? 0 : insets.top,
      paddingLeft: insets.left,
      paddingRight: insets.right,
    }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: bas }}
          keyboardShouldPersistTaps="handled"
          // iOS : le champ actif reste visible au-dessus du clavier (audit UX du
          // 05/10/2026). Android redimensionne déjà la fenêtre.
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  // Les blocs d'un écran ne se touchent jamais (un champ collé à son bouton, 28/10/2026) ; un écran
  // qui règle lui-même ses écarts passe le sien par `style`.
  padded: { paddingHorizontal: spacing.ecran, gap: spacing.md },
  // Tablette : le contenu se centre à sa largeur de lecture ; le fond reste pleine largeur.
  centre: { width: '100%', alignSelf: 'center' },
});
