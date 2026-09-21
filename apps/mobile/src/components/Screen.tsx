import { ReactNode } from 'react';
import { StyleSheet, View, ScrollView, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: ViewStyle;
}

/** Conteneur d'écran : fond de marque + zone sûre. */
export function Screen({ children, scroll, padded = true, style }: ScreenProps) {
  // flex: 1 hors défilement, sinon les enfants qui s'étirent (listes, états
  // centrés) s'écrasent sur la hauteur de leur contenu.
  const inner = (
    <View style={[!scroll && styles.plein, padded && styles.padded, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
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
  safe: { flex: 1, backgroundColor: theme.colors.indigo900 },
  plein: { flex: 1 },
  padded: { paddingHorizontal: theme.spacing.xl },
  scrollContent: { flexGrow: 1, paddingBottom: theme.spacing.xxxl },
});
