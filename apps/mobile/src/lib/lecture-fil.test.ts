import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { Message } from '@presta/types';
const source = vi.hoisted(() => ({ focus: true, etat: 'active', changement: (_etat: string) => {} }));
vi.mock('@react-navigation/native', () => ({ useIsFocused: () => source.focus }));
vi.mock('react-native', () => ({ AppState: { get currentState() { return source.etat; }, addEventListener: (_: string, rappel: (e: string) => void) => {
  source.changement = rappel; return { remove: vi.fn() };
} } }));
import { useLectureFil } from './lecture-fil';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
beforeEach(() => { source.focus = true; source.etat = 'active'; });
afterEach(async () => { await act(async () => rendu?.unmount()); });

describe('écran visible et actif avant accusé de lecture', () => {
  it('suspend la lecture hors focus et en arrière-plan, reprend les IDs visibles au retour', async () => {
    const marquer = vi.fn(async (_ids: readonly string[]) => {});
    let h: ReturnType<typeof useLectureFil>;
    function Vue() {
      const lecture = useLectureFil(marquer);
      useLayoutEffect(() => { h = lecture; });
      return null;
    }
    await act(async () => { rendu = create(createElement(Vue)); });
    source.focus = false; await act(async () => rendu.update(createElement(Vue)));
    await act(async () => h.onViewableItemsChanged({ viewableItems: [{ item: { id: 'visible' } as Message, isViewable: true, key: 'visible', index: 0 }] }));
    expect(marquer).not.toHaveBeenCalled();
    await act(async () => source.changement('background'));
    source.focus = true; await act(async () => rendu.update(createElement(Vue)));
    expect(marquer).not.toHaveBeenCalled();
    await act(async () => source.changement('active'));
    expect(marquer).toHaveBeenCalledExactlyOnceWith(['visible']);
  });

  it('lit une pièce plus haute que l’écran par le second seuil, sans doublon avec le premier', async () => {
    const marquer = vi.fn(async (_ids: readonly string[]) => {});
    let h: ReturnType<typeof useLectureFil>;
    function Vue() {
      const lecture = useLectureFil(marquer);
      useLayoutEffect(() => { h = lecture; });
      return null;
    }
    await act(async () => { rendu = create(createElement(Vue)); });
    const vu = (id: string) => ({ viewableItems: [{ item: { id } as Message, isViewable: true, key: id, index: 0 }] });
    const [bulle, ecran] = h!.viewabilityConfigCallbackPairs;
    await act(async () => ecran.onViewableItemsChanged(vu('photo')));
    expect(marquer).toHaveBeenLastCalledWith(['photo']);
    await act(async () => bulle.onViewableItemsChanged(vu('photo')));
    expect(marquer).toHaveBeenCalledTimes(1);
    expect(bulle.viewabilityConfig).toMatchObject({ itemVisiblePercentThreshold: 60 });
  });
});
