import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View, ScrollView, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from '../theme';
import { LARGEUR, useMiseEnPage, type Largeur } from '../lib/miseEnPage';
import { useMargeSousTabBar } from '../lib/tabBar';

// Une zone de contenu intégrée (fil sur tablette) hérite des marges déjà consommées.
const MargesAppliquees = createContext({ haut: false, cotes: false });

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
  const margesParentes = useContext(MargesAppliquees);
  const { tablette } = useMiseEnPage();
  const margeTabBar = useMargeSousTabBar();
  const bas = sousTabBar ? margeTabBar : spacing.xl;

  // flex: 1 hors défilement, sinon listes et états centrés s'écrasent.
  const inner = (
    <View style={[!scroll && styles.plein, tablette && [styles.centre, { maxWidth: LARGEUR[largeur] }], padded && styles.padded, style]}>
      <MargesAppliquees.Provider value={{ haut: margesParentes.haut || !pleinEcran, cotes: true }}>
        {children}
      </MargesAppliquees.Provider>
    </View>
  );

  return (
    // Les marges sont connues dès ce rendu : une nouvelle SafeAreaView native les
    // appliquait après la première image et faisait descendre le contenu de l'onglet.
    <View style={[styles.plein, {
      backgroundColor: c.fond,
      paddingTop: pleinEcran || margesParentes.haut ? 0 : insets.top,
      paddingLeft: margesParentes.cotes ? 0 : insets.left,
      paddingRight: margesParentes.cotes ? 0 : insets.right,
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
