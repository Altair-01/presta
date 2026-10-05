import type { ReactNode } from 'react';
import { StyleSheet, View, ScrollView, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { size, spacing, useTheme } from '../theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** Écran racine d'onglet : le contenu passe sous la tab bar flottante. */
  sousTabBar?: boolean;
  style?: ViewStyle;
}

/** Couche contenu : opaque, pleine largeur, zone sûre en haut. */
export function Screen({ children, scroll, padded = true, sousTabBar, style }: ScreenProps) {
  const { c } = useTheme();
  const bas = sousTabBar ? size.sousTabBar : spacing.xl;

  // flex: 1 hors défilement, sinon listes et états centrés s'écrasent.
  const inner = (
    <View style={[!scroll && styles.plein, padded && styles.padded, style]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.plein, { backgroundColor: c.fond }]} edges={['top', 'left', 'right']}>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  padded: { paddingHorizontal: spacing.ecran },
});
