import { useState } from 'react';
import {
  View,
  Image,
  Modal,
  FlatList,
  ScrollView,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, size, spacing, useTheme } from '../theme';
import { t } from '../lib/langue';
import { Icone } from './Icone';
import { Typo } from './Typo';
import { useCoinFenetre } from '../../modules/coin-fenetre';

/** Proportions déjà lues, pour qu'une photo revue ne saute pas à l'affichage. */
const proportions = new Map<string, number>();

/** Une photo très allongée reste un peu visible, sans envahir la ligne. */
const borner = (ratio: number) => Math.min(3, Math.max(0.4, ratio));

type Taille = { hauteur: number; largeurMin?: number } | { largeurMax: number; hauteurMax: number };

function dimensions(taille: Taille, ratio: number) {
  // Une photo très étroite garde une largeur utile : l'image reste entière, centrée.
  if ('hauteur' in taille) return { width: Math.max(taille.largeurMin ?? 0, Math.round(taille.hauteur * ratio)), height: taille.hauteur };
  const { largeurMax, hauteurMax } = taille;
  return ratio >= largeurMax / hauteurMax
    ? { width: largeurMax, height: Math.round(largeurMax / ratio) }
    : { width: Math.round(hauteurMax * ratio), height: hauteurMax };
}

/**
 * Une photo montrée entière : le cadre prend ses proportions, rien n'est
 * rogné. À hauteur donnée (une rangée de photos), ou tenue dans une boîte
 * (une pièce jointe). Tant que l'image n'est pas lue, le cadre est en 4:3.
 */
export function PhotoEntiere({
  uri,
  onPress,
  onLongPress,
  libelle,
  style,
  ...taille
}: Taille & {
  uri: string;
  onPress?: () => void;
  onLongPress?: () => void;
  libelle?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const [ratio, setRatio] = useState(() => proportions.get(uri) ?? 4 / 3);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress ? 'imagebutton' : 'image'}
      accessibilityLabel={libelle}
      style={[styles.cadre, { backgroundColor: c.surfaceAlt }, style]}
    >
      <Image
        source={{ uri }}
        style={dimensions(taille as Taille, ratio)}
        resizeMode="contain"
        onLoad={(e) => {
          const { width, height } = e.nativeEvent.source;
          if (!width || !height) return;
          const lu = borner(width / height);
          proportions.set(uri, lu);
          setRatio(lu);
        }}
      />
    </Pressable>
  );
}

/**
 * Visionneuse plein écran : les photos en entier, une par page, que l'on fait
 * défiler du doigt. Sur iPhone, on zoome en pinçant. `index` à `null` : fermée.
 */
export function Visionneuse({ photos, index, onFermer }: { photos: string[]; index: number | null; onFermer: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const coin = useCoinFenetre();
  const { width, height } = useWindowDimensions();
  const [courante, setCourante] = useState(0);
  const depart = index ?? 0;

  return (
    <Modal
      visible={index !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onShow={() => setCourante(depart)}
      onRequestClose={onFermer}
    >
      <View style={[styles.fond, { backgroundColor: c.fond }]} accessibilityViewIsModal>
        <FlatList
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={depart}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(uri, i) => `${i}-${uri}`}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setCourante(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={styles.page}
              maximumZoomScale={4}
              minimumZoomScale={1}
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Image
                source={{ uri: item }}
                style={{ width, height }}
                resizeMode="contain"
                accessibilityLabel={t('Photo {n} sur {total}', { n: i + 1, total: photos.length })}
              />
            </ScrollView>
          )}
        />
        <View style={[styles.barre, { top: insets.top + spacing.xs, left: spacing.ecran + coin.gauche }]} pointerEvents="box-none">
          {photos.length > 1 ? (
            <View style={[styles.compteur, { backgroundColor: c.surface }]}>
              <Typo niveau="footnote" chiffres>
                {`${courante + 1} / ${photos.length}`}
              </Typo>
            </View>
          ) : (
            <View />
          )}
          <Pressable
            onPress={onFermer}
            accessibilityRole="button"
            accessibilityLabel={t('Fermer')}
            hitSlop={8}
            style={[styles.fermer, { backgroundColor: c.surface }]}
          >
            <Icone nom="close" taille={24} couleur={c.texte} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  cadre: { borderRadius: radius.champ, overflow: 'hidden', alignSelf: 'flex-start' },
  fond: { flex: 1 },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  barre: {
    position: 'absolute',
    left: spacing.ecran,
    right: spacing.ecran,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  compteur: { borderRadius: radius.pilule, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs },
  fermer: { width: size.cible, height: size.cible, borderRadius: size.cible / 2, alignItems: 'center', justifyContent: 'center' },
});
