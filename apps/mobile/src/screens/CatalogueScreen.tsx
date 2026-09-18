import { View, StyleSheet, Pressable, FlatList } from 'react-native';
import { Screen, Typo } from '../components';
import { theme } from '../theme';
import { supabase } from '../lib/supabase';
import { CATEGORIES, Category } from '../lib/categories';

export function CatalogueScreen() {
  return (
    <Screen padded={false}>
      <FlatList
        data={CATEGORIES}
        keyExtractor={(c) => c.key}
        numColumns={2}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={<Header />}
        renderItem={({ item }) => <CategoryCard category={item} />}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

function Header() {
  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <View style={styles.headerText}>
          <Typo variant="caption" color={theme.colors.brassSoft} style={styles.eyebrow}>
            CATALOGUE
          </Typo>
          <Typo variant="h1" color={theme.colors.bone}>
            Quelle prestation ?
          </Typo>
        </View>
        <Pressable
          onPress={() => supabase.auth.signOut()}
          accessibilityRole="button"
          hitSlop={12}
        >
          <Typo variant="bodySm" color={theme.colors.boneDim}>
            Déconnexion
          </Typo>
        </Pressable>
      </View>
      <Typo variant="body" color={theme.colors.boneDim} style={styles.sub}>
        Choisis une catégorie pour voir les prestataires vérifiés.
      </Typo>
    </View>
  );
}

function CategoryCard({ category }: { category: Category }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={category.label}
    >
      <View style={styles.badge}>
        <Typo variant="h3" color={theme.colors.indigo900} serif>
          {category.label.charAt(0)}
        </Typo>
      </View>
      <Typo variant="h3" color={theme.colors.bone} style={styles.cardTitle}>
        {category.label}
      </Typo>
      <Typo variant="caption" color={theme.colors.boneDim}>
        {category.hint}
      </Typo>
    </Pressable>
  );
}

const GAP = theme.spacing.md;

const styles = StyleSheet.create({
  list: { paddingHorizontal: theme.spacing.xl, paddingBottom: theme.spacing.xxxl },
  row: { gap: GAP },
  header: { paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.xl },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerText: { flex: 1 },
  eyebrow: { letterSpacing: 2, marginBottom: theme.spacing.xs },
  sub: { marginTop: theme.spacing.sm },
  card: {
    flex: 1,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.line,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    marginBottom: GAP,
    minHeight: 132,
  },
  cardPressed: { borderColor: theme.colors.brass, opacity: 0.9 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.brassSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
  },
  cardTitle: { marginBottom: theme.spacing.xs },
});
