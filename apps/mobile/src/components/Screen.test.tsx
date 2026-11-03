import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
vi.mock('react-native', () => ({ View: 'View', ScrollView: 'ScrollView', StyleSheet: { create: (x: unknown) => x } }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, left: 32, right: 16, bottom: 20 }) }));
vi.mock('../lib/miseEnPage', () => ({ useMiseEnPage: () => ({ tablette: true }), LARGEUR: { lecture: 720 } }));
import { Screen } from './Screen';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
afterEach(async () => { await act(async () => rendu?.unmount()); });
const marges = () => rendu.root.findAllByType(View).map((v) => v.props.style).filter((s) => Array.isArray(s) && s[1]?.paddingTop !== undefined).map((s) => s[1]);
const fil = () => <Screen>conversation</Screen>;
describe('zone sûre des panneaux intégrés', () => {
  it('D4 : une seule marge de fenêtre pour un Screen contenant le fil, même sur trois niveaux', async () => {
    await act(async () => { rendu = create(<Screen><Screen>{fil()}</Screen></Screen>); });
    expect(marges().map(({ paddingTop, paddingLeft, paddingRight }) => [paddingTop, paddingLeft, paddingRight])).toEqual([[24, 32, 16], [0, 0, 0], [0, 0, 0]]);
  });
  it('consomme séparément les côtés et le haut si le parent est plein écran', async () => {
    await act(async () => { rendu = create(<Screen pleinEcran>{fil()}</Screen>); });
    expect(marges().map(({ paddingTop, paddingLeft, paddingRight }) => [paddingTop, paddingLeft, paddingRight])).toEqual([[0, 32, 16], [24, 0, 0]]);
  });
});
