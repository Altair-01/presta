import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

/**
 * R30-1 (revue Codex du 05/11/2026) : le conteneur des onglets porte `tabbar` sur iOS seulement.
 * Le natif Android de React Native 0.86 lève « Invalid accessibility role value: tabbar » : il
 * garde son comportement d'avant (aucun rôle sur le conteneur). Rendu réel de `TabBar`, plateforme
 * imposée par le test, module rechargé pour chaque plateforme.
 */
const plateforme = vi.hoisted(() => ({ OS: 'ios' as 'ios' | 'android' }));
vi.mock('react-native', () => ({
  View: 'View',
  Pressable: 'Pressable',
  StyleSheet: { create: (x: unknown) => x, absoluteFill: {}, hairlineWidth: 1 },
  AccessibilityInfo: {
    isReduceTransparencyEnabled: () => Promise.resolve(false),
    addEventListener: () => ({ remove: () => {} }),
  },
  Platform: {
    get OS() {
      return plateforme.OS;
    },
  },
}));
vi.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0, top: 0, left: 0, right: 0 }) }));
vi.mock('./Typo', () => ({ Typo: 'Typo' }));
vi.mock('./Icone', () => ({ Icone: 'Icone' }));
vi.mock('../theme', () => ({
  elevation: { flottant: {} },
  glass: { navigation: { intensite: 50 } },
  radius: { conteneur: 28 },
  size: { tabBar: 70 },
  spacing: { md: 14, xs: 4 },
  useTheme: () => ({ c: new Proxy({}, { get: () => '#000' }) }),
}));
vi.mock('../lib/langue', () => ({ t: (s: string, v?: Record<string, string>) => (v ? `${v.libelle}, ${v.badge} non lus` : s) }));
vi.mock('../lib/miseEnPage', () => ({ useMiseEnPage: () => ({ tablette: false, largeurFenetre: 390 }) }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const routes = ['Decouvrir', 'Reservations', 'Messages', 'Profil'].map((name) => ({ key: `${name}-cle`, name }));
let rendu: ReactTestRenderer;
let navigation: { emit: ReturnType<typeof vi.fn>; navigate: ReturnType<typeof vi.fn> };

async function rendre(os: 'ios' | 'android', index = 0) {
  plateforme.OS = os;
  vi.resetModules();
  const { TabBar } = await import('./TabBar');
  navigation = { emit: vi.fn(() => ({ defaultPrevented: false })), navigate: vi.fn() };
  const descriptors = Object.fromEntries(
    routes.map((r) => [r.key, { options: r.name === 'Messages' ? { tabBarBadge: 3 } : {} }]),
  );
  const props = { state: { index, routes }, navigation, descriptors } as unknown as Parameters<typeof TabBar>[0];
  await act(async () => {
    rendu = create(createElement(TabBar, props));
  });
}
const conteneur = () => rendu.root.findAll((n) => (n.type as unknown) === 'View' && n.findAllByType('Pressable' as never).length === 4 && n.children.some((c) => typeof c !== 'string' && (c.type as unknown) === 'Pressable'))[0];
const onglets = () => rendu.root.findAllByType('Pressable' as never);

beforeEach(() => vi.clearAllMocks());
afterEach(async () => {
  await act(async () => rendu?.unmount());
});

describe('TabBar : rôle du conteneur selon la plateforme (R30-1)', () => {
  it('iOS : le conteneur est une barre d’onglets', async () => {
    await rendre('ios');
    expect(conteneur().props.accessibilityRole).toBe('tabbar');
  });

  it('Android : aucun rôle invalide n’est transmis au natif', async () => {
    await rendre('android');
    expect(conteneur().props.accessibilityRole).toBeUndefined();
    // Nulle part dans l'arbre : aucune vue ne porte `tabbar`.
    expect(rendu.root.findAll((n) => n.props.accessibilityRole === 'tabbar')).toHaveLength(0);
  });

  it.each(['ios', 'android'] as const)('%s : quatre onglets `tab`, sélection, badge et commandes conservés', async (os) => {
    await rendre(os, 2);
    const liste = onglets();
    expect(liste).toHaveLength(4);
    expect(liste.map((o) => o.props.accessibilityRole)).toEqual(['tab', 'tab', 'tab', 'tab']);
    expect(liste.map((o) => o.props.accessibilityState.selected)).toEqual([false, false, true, false]);
    expect(liste.map((o) => o.props.accessibilityLabel)).toEqual(['Accueil', 'Réservations', 'Messages, 3 non lus', 'Profil']);
    // Toucher un autre onglet navigue ; l'onglet actif ne renavigue pas.
    await act(async () => liste[3].props.onPress());
    expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Profil-cle', canPreventDefault: true });
    expect(navigation.navigate).toHaveBeenCalledWith('Profil');
    navigation.navigate.mockClear();
    await act(async () => liste[2].props.onPress());
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
