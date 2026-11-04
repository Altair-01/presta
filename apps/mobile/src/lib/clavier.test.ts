import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
const source = vi.hoisted(() => ({ os: 'android', visible: false, rappels: new Map<string, (e: unknown) => void>() }));
vi.mock('react-native', () => ({
  Platform: { get OS() { return source.os; } },
  Keyboard: { isVisible: () => source.visible, addListener: (nom: string, cb: (e: unknown) => void) => {
    source.rappels.set(nom, cb); return { remove: () => source.rappels.delete(nom) };
  } },
  LayoutAnimation: { configureNext: vi.fn(), create: vi.fn() },
}));
import { useMargeClavier } from './clavier';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
afterEach(async () => { await act(async () => rendu?.unmount()); source.rappels.clear(); source.visible = false; });
async function monter() {
  let marge: number;
  function Vue() {
    const valeur = useMargeClavier(48);
    useLayoutEffect(() => { marge = valeur; });
    return null;
  }
  await act(async () => { rendu = create(createElement(Vue)); });
  return () => marge;
}
describe('marge de la barre fixe et clavier', () => {
  it('Android : retire la zone sûre quand l’IME la couvre, la rétablit à la fermeture', async () => {
    source.os = 'android'; const lire = await monter(); expect(lire()).toBe(48);
    await act(async () => source.rappels.get('keyboardDidShow')?.({})); expect(lire()).toBe(0);
    await act(async () => source.rappels.get('keyboardDidHide')?.({})); expect(lire()).toBe(48);
  });
  it('Android : tient compte d’un clavier déjà ouvert au montage', async () => {
    source.os = 'android'; source.visible = true; const lire = await monter(); expect(lire()).toBe(0);
  });
  it('iOS : conserve la hauteur manuelle existante, sans double évitement', async () => {
    source.os = 'ios'; const lire = await monter(); expect(lire()).toBe(48);
    await act(async () => source.rappels.get('keyboardWillShow')?.({ endCoordinates: { height: 300 }, duration: 100 })); expect(lire()).toBe(300);
    await act(async () => source.rappels.get('keyboardWillHide')?.({ duration: 100 })); expect(lire()).toBe(48);
  });
});
