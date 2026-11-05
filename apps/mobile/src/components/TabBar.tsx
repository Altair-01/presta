import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, AccessibilityInfo, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { elevation, glass, radius, size, spacing, useTheme } from '../theme';
import type { OngletsParamList } from '../navigation/types';
import { t } from '../lib/langue';
import { useMiseEnPage } from '../lib/miseEnPage';

const onglets: Record<
  keyof OngletsParamList,
  { libelle: string; actif: NomIcone; inactif: NomIcone }
> = {
  Decouvrir: { libelle: t('Accueil'), actif: 'home', inactif: 'home-outline' },
  Reservations: { libelle: t('Réservations'), actif: 'calendar', inactif: 'calendar-outline' },
  Messages: { libelle: t('Messages'), actif: 'chatbubbles', inactif: 'chatbubbles-outline' },
  Profil: { libelle: t('Profil'), actif: 'person-circle', inactif: 'person-circle-outline' },
};

/** Rôle du conteneur des onglets : `tabbar` sur iOS seulement (voir le rendu). */
export const roleBarre = Platform.OS === 'ios' ? ('tabbar' as const) : undefined;

function useReduireTransparence() {
  const [actif, setActif] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled().then(setActif);
    const abonnement = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setActif);
    return () => abonnement.remove();
  }, []);
  return actif;
}

/**
 * Tab bar flottante, recette de verre « navigation » (charte « Orange » : verre blanc à 90 %,
 * 70 de haut, rayon 28, à 14 des bords et 20 du bas). Couche UI séparée du contenu, qui
 * passe dessous. L'onglet actif porte l'orange accentué, une icône pleine et un libellé gras :
 * la sélection ne repose pas sur la couleur seule.
 */
export function TabBar({ state, navigation, descriptors }: BottomTabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const opaque = useReduireTransparence();
  // Tablette : une barre de la largeur d'un téléphone, centrée, plutôt qu'étirée sur tout l'écran.
  const { tablette, largeurFenetre } = useMiseEnPage();
  const marge = tablette ? Math.max(14, (largeurFenetre - 520) / 2) : 14;

  return (
    <View
      style={[
        styles.flottante,
        { bottom: Math.max(insets.bottom, 20), left: marge, right: marge },
        { shadowColor: c.ombre },
        elevation.flottant,
      ]}
    >
      {/* iOS : le rôle `tab` des onglets ne porte aucun trait ; c'est la barre (`tabbar`) qui fait
          annoncer « Onglet, 2 sur 4 » par VoiceOver et les expose comme onglets (audit iOS du 05/11/2026).
          iOS seulement : le natif Android (RN 0.86) refuse `tabbar` (« Invalid accessibility role
          value ») ; il y garde son comportement d'avant, sans rôle, ses onglets portant `tab`. */}
      <View accessibilityRole={roleBarre} style={[styles.coque, { borderColor: c.bordure }]}>
        {opaque ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.surface }]} />
        ) : (
          <>
            <BlurView
              intensity={glass.navigation.intensite}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.verre }]} />
          </>
        )}

        {state.routes.map((route, index) => {
          const cle = route.name as keyof OngletsParamList;
          const onglet = onglets[cle];
          const actif = state.index === index;
          const badge = descriptors[route.key].options.tabBarBadge;
          const couleur = actif ? c.accent : c.texteTertiaire;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: actif }}
              accessibilityLabel={
                badge ? t('{libelle}, {badge} non lus', { libelle: onglet.libelle, badge: badge }) : onglet.libelle
              }
              onPress={() => {
                const evenement = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!actif && !evenement.defaultPrevented) navigation.navigate(route.name);
              }}
              style={styles.onglet}
            >
              <View>
                <Icone nom={actif ? onglet.actif : onglet.inactif} taille={26} couleur={couleur} />
                {badge ? (
                  <View style={[styles.badge, { backgroundColor: c.cta }]}>
                    <Typo niveau="caption2" couleur={c.surCta} chiffres>
                      {badge}
                    </Typo>
                  </View>
                ) : null}
              </View>
              <Typo
                niveau="caption2"
                couleur={couleur}
                style={actif ? { fontWeight: '700' } : { fontWeight: '500' }}
                numberOfLines={1}
              >
                {onglet.libelle}
              </Typo>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flottante: { position: 'absolute', left: spacing.md, right: spacing.md },
  coque: {
    flexDirection: 'row',
    height: size.tabBar,
    borderRadius: radius.conteneur,
    overflow: 'hidden',
    // Liseré d'un pixel pour détacher la couche du contenu.
    borderWidth: StyleSheet.hairlineWidth,
  },
  onglet: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: size.cible,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
