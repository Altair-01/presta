import { useEffect, useId, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { radius, spacing, useTheme } from '../theme';
import { useMouvementReduit } from '../lib/mouvement';
import { t } from '../lib/langue';
import { Typo } from './Typo';

const TraitAnime = Animated.createAnimatedComponent(Path);
const CercleAnime = Animated.createAnimatedComponent(Circle);
const GroupeAnime = Animated.createAnimatedComponent(G);

const ETOILE = 'M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z';

/** Entre `debut` et `fin` de l'avancement (0 à 1), la valeur va de `de` à `a`. */
const entre = (v: Animated.Value, debut: number, fin: number, de = 0, a = 1) =>
  v.interpolate({ inputRange: [debut, fin], outputRange: [de, a], extrapolate: 'clamp' });

type Couleurs = ReturnType<typeof useTheme>['c'];
type Dessin = (p: { trait: Animated.Value; c: Couleurs; id: string }) => ReactNode;

/** Chercher : la loupe se trace, puis deux fiches vérifiées apparaissent. */
const Chercher: Dessin = ({ trait, c, id }) => (
  <>
    <Rect x="30" y="18" width="140" height="34" rx="17" fill={c.surface} stroke={c.bordure} />
    <CercleAnime cx="50" cy="34" r="6" fill="none" stroke={c.texte} strokeWidth="2.4" strokeDasharray={[37.7, 37.7]} strokeDashoffset={entre(trait, 0, 0.5, 37.7, 0)} />
    <TraitAnime d="M54.5 38.5 59 43" fill="none" stroke={c.texte} strokeWidth="2.4" strokeLinecap="round" opacity={entre(trait, 0.45, 0.6)} />
    <Rect x="68" y="30" width="62" height="8" rx="4" fill={c.texte} opacity={0.82} />
    {[0, 1].map((i) => (
      <GroupeAnime key={i} opacity={entre(trait, 0.4 + i * 0.2, 0.7 + i * 0.2)}>
        <Rect x="30" y={64 + i * 34} width="140" height="28" rx="11" fill={c.surface} stroke={c.bordure} />
        <Circle cx="47" cy={78 + i * 34} r="8" fill={`url(#o${id})`} opacity={i ? 0.55 : 1} />
        <Rect x="63" y={74.5 + i * 34} width={i ? 46 : 58} height="7" rx="3.5" fill={c.texte} opacity={i ? 0.22 : 0.82} />
        <Circle cx="153" cy={78 + i * 34} r="7" fill={c.laiton} />
        <Path d={`M149.8 ${78 + i * 34}l2.3 2.3 4.2-4.6`} fill="none" stroke={c.surLaiton} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </GroupeAnime>
    ))}
  </>
);

/** Demander une date : dans le calendrier, le jour choisi apparaît et se coche. */
const Reserver: Dessin = ({ trait, c, id }) => (
  <>
    <Rect x="48" y="14" width="104" height="112" rx="16" fill={c.surface} stroke={c.bordure} />
    <Rect x="62" y="27" width="44" height="8" rx="4" fill={c.texte} opacity={0.82} />
    {[0, 1, 2].flatMap((j) =>
      [0, 1, 2, 3].map((i) => <Rect key={`${i}-${j}`} x={62 + i * 20.7} y={48 + j * 23} width="14" height="14" rx="5" fill={c.surfaceAlt} />),
    )}
    <GroupeAnime opacity={entre(trait, 0.15, 0.5)}>
      <Rect x="99.4" y="67" width="22" height="22" rx="8" fill={`url(#o${id})`} />
    </GroupeAnime>
    <TraitAnime d="M105.4 78.2l3.4 3.4 6.4-7" fill="none" stroke={c.surCta} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[14.3, 14.3]} strokeDashoffset={entre(trait, 0.5, 1, 14.3, 0)} />
  </>
);

/** Donner son avis : dans la bulle, les cinq étoiles s'allument l'une après l'autre. */
const Noter: Dessin = ({ trait, c }) => (
  <>
    <Path d="M52 22h96a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H84l-18 17 3-17H52a16 16 0 0 1-16-16V38a16 16 0 0 1 16-16Z" fill={c.surface} stroke={c.bordure} />
    {[0, 1, 2, 3, 4].map((i) => (
      <G key={i} transform={`translate(${45 + i * 22} 33)`}>
        <Path d={ETOILE} fill={c.surfaceAlt} />
        <TraitAnime d={ETOILE} fill={c.laiton} opacity={entre(trait, 0.1 + i * 0.15, 0.35 + i * 0.15)} />
      </G>
    ))}
    <Rect x="52" y="68" width="76" height="7" rx="3.5" fill={c.texte} opacity={0.22} />
  </>
);

/**
 * « Comment ça marche », en trois cartes illustrées (accueil du visiteur) : chercher, demander une
 * date, donner son avis. Quand `joue` passe à vrai (la section entre dans l'écran), les cartes
 * montent l'une après l'autre et leur dessin se compose, une seule fois. Avec « Réduire les
 * animations », tout est là d'emblée. Les dessins sont décoratifs : le texte dit tout.
 */
export function CommentCaMarche({ joue, largeur }: { joue: boolean; largeur: number }) {
  const { c } = useTheme();
  const reduit = useMouvementReduit();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const etapes: { titre: string; texte: string; Dessin: Dessin }[] = [
    { titre: t('Cherchez'), texte: t('Un métier, un lieu, une date : seuls les prestataires vérifiés par l’équipe apparaissent.'), Dessin: Chercher },
    { titre: t('Demandez une date'), texte: t('Le prestataire vous répond, et vous échangez dans la messagerie.'), Dessin: Reserver },
    { titre: t('Donnez votre avis'), texte: t('Après la prestation, votre note aide les prochains clients à choisir.'), Dessin: Noter },
  ];
  // Par carte : l'entrée (opacité et montée, sur le fil natif) et l'avancement du dessin (les
  // attributs SVG ne passent pas par le fil natif).
  const [valeurs] = useState(() => etapes.map(() => ({ entree: new Animated.Value(0), trait: new Animated.Value(0) })));

  useEffect(() => {
    if (reduit) {
      valeurs.forEach((v) => {
        v.entree.setValue(1);
        v.trait.setValue(1);
      });
      return;
    }
    if (!joue) return;
    const animation = Animated.stagger(
      110,
      valeurs.map((v) =>
        Animated.parallel([
          Animated.timing(v.entree, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(v.trait, { toValue: 1, duration: 800, delay: 180, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        ]),
      ),
    );
    animation.start();
    return () => animation.stop();
  }, [joue, reduit, valeurs]);

  return (
    <>
      {etapes.map(({ titre, texte, Dessin: Scene }, i) => (
        <Animated.View
          key={titre}
          style={[
            styles.carte,
            { width: largeur, backgroundColor: c.surface, borderColor: c.separateur },
            { opacity: valeurs[i].entree, transform: [{ translateY: entre(valeurs[i].entree, 0, 1, 12, 0) }] },
          ]}
        >
          <View style={[styles.scene, { backgroundColor: c.surfaceAlt }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Svg width="100%" height="100%" viewBox="0 0 200 140">
              <Defs>
                <LinearGradient id={`o${id}`} x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={c.degrade[0]} />
                  <Stop offset="1" stopColor={c.degrade[1]} />
                </LinearGradient>
              </Defs>
              <Scene trait={valeurs[i].trait} c={c} id={id} />
            </Svg>
          </View>
          <View style={styles.titre}>
            <View style={[styles.numero, { backgroundColor: c.laitonVoile }]} accessibilityElementsHidden importantForAccessibility="no">
              <Typo niveau="caption1" couleur={c.laitonTexte} style={styles.chiffre}>
                {i + 1}
              </Typo>
            </View>
            <Typo niveau="headline" style={styles.plein}>
              {titre}
            </Typo>
          </View>
          <Typo niveau="subheadline" couleur={c.texteSecondaire}>
            {texte}
          </Typo>
        </Animated.View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  carte: { padding: spacing.sm, paddingBottom: spacing.md, borderRadius: radius.carte, borderWidth: StyleSheet.hairlineWidth, gap: spacing.xs },
  scene: { aspectRatio: 200 / 140, borderRadius: radius.champ, overflow: 'hidden', marginBottom: spacing.xxs },
  titre: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  numero: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  chiffre: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  plein: { flex: 1 },
});
