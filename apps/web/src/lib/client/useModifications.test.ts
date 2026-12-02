import { createElement, useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useModifications } from './useModifications';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer, h: ReturnType<typeof useModifications>;
let valeur: string, pret: boolean; let doc: EventTarget, fenetre: EventTarget;
const assigner = vi.fn();
function Vue() { const x = useModifications(valeur, pret); useLayoutEffect(() => { h = x; }); return null; }
const changer = async (s: string, charge = true) => { valeur = s; pret = charge; await act(async () => rendu.update(createElement(Vue))); };
beforeEach(async () => {
  valeur = ''; pret = false; assigner.mockReset();
  doc = new EventTarget(); fenetre = Object.assign(new EventTarget(), { location: { href: 'https://exemple.invalid/espace/fiche', origin: 'https://exemple.invalid', pathname: '/espace/fiche', search: '', assign: assigner } });
  vi.stubGlobal('document', doc); vi.stubGlobal('window', fenetre);
  await act(async () => { rendu = create(createElement(Vue)); });
});
afterEach(async () => { await act(async () => rendu.unmount()); vi.unstubAllGlobals(); });
it('le chargement initial ne compte pas comme une modification ; revenir aux valeurs l’annule', async () => {
  await changer('nom lu'); expect(h.modifie).toBe(false);
  await changer('nouveau nom'); expect(h.modifie).toBe(true);
  await changer('nom lu'); expect(h.modifie).toBe(false);
});
it('une modification protège le rechargement et seul un succès accepté enlève cette protection', async () => {
  await changer('lu'); await changer('saisie');
  const e = new Event('beforeunload', { cancelable: true }); fenetre.dispatchEvent(e); expect(e.defaultPrevented).toBe(true);
  await act(async () => h.accepter()); expect(h.modifie).toBe(false);
  const apres = new Event('beforeunload', { cancelable: true }); fenetre.dispatchEvent(apres); expect(apres.defaultPrevented).toBe(false);
});
it('un lien est annulable, sans bloquer l’ouverture séparée ou le téléchargement', async () => {
  await changer('lu'); await changer('saisie');
  const cliquer = (extra: object = {}, attributs: object = {}) => {
    const a = { href: 'https://exemple.invalid/espace', target: '', hasAttribute: () => false, ...attributs };
    const e = Object.assign(new Event('click', { cancelable: true }), { button: 0, ...extra });
    Object.defineProperty(e, 'target', { value: { closest: () => a } }); doc.dispatchEvent(e); return e;
  };
  let clic!: Event; await act(async () => { clic = cliquer(); });
  expect(clic.defaultPrevented).toBe(true); expect(h.destination).toBe('https://exemple.invalid/espace');
  expect(cliquer({ ctrlKey: true }).defaultPrevented).toBe(false);
  expect(cliquer({}, { hasAttribute: () => true }).defaultPrevented).toBe(false);
  await act(async () => h.rester()); expect(h.destination).toBeNull();
  await act(async () => { cliquer(); }); await act(async () => h.quitter()); expect(assigner).toHaveBeenCalledWith('https://exemple.invalid/espace');
  const sortir = new Event('beforeunload', { cancelable: true }); fenetre.dispatchEvent(sortir); expect(sortir.defaultPrevented).toBe(false);
});
