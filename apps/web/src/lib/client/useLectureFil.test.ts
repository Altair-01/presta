import { createElement, useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import type { Message } from '@presta/types';
import { useLectureFil } from './useLectureFil';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
type ElementLu = { dataset: { messageId: string }; top: number; bottom: number; scrollIntoView: ReturnType<typeof vi.fn>; getBoundingClientRect: () => DOMRect };
let rendu: ReactTestRenderer;
let h: ReturnType<typeof useLectureFil>;
let elements: ElementLu[], messages: Message[];
let focus: boolean, modal: boolean;
let mutation: () => void;
let doc: EventTarget & { visibilityState: string };
let fenetre: EventTarget;
let bas: { current: HTMLDivElement };
let conteneur: { current: HTMLDivElement }, composeur: { current: HTMLDivElement };
let marquer: ReturnType<typeof vi.fn<(ids: string[]) => Promise<boolean>>>;
const element = (id: string, top: number): ElementLu => {
  const e: ElementLu = { dataset: { messageId: id }, top, bottom: top + 80, scrollIntoView: vi.fn(), getBoundingClientRect: () => ({ top: e.top, bottom: e.bottom, height: e.bottom - e.top, width: 300 }) as DOMRect };
  return e;
};
const m = (id: string) => ({ id, auteur_id: 'autre', lu_le: null, created_at: '2026-11-04T10:00:00Z' }) as Message;
function Vue() {
  const lecture = useLectureFil({ messages, compte: 'moi', pret: true, marquerLus: marquer, conteneur, composeur, bas });
  useLayoutEffect(() => { h = lecture; });
  return null;
}
const avancer = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
beforeEach(() => {
  vi.useFakeTimers(); focus = true; modal = false;
  elements = [element('visible', 200), element('sous-composeur', 710)]; messages = elements.map((e) => m(e.dataset.messageId));
  marquer = vi.fn(async () => true);
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => focus, body: {},
    querySelector: (s: string) => s === '.entete' ? { getBoundingClientRect: () => ({ bottom: 100 }) } : modal ? {} : null });
  fenetre = Object.assign(new EventTarget(), { innerHeight: 800, scrollBy: vi.fn() });
  conteneur = { current: { querySelectorAll: () => elements } as unknown as HTMLDivElement };
  composeur = { current: { getBoundingClientRect: () => ({ top: 700, height: 100 }) } as unknown as HTMLDivElement };
  bas = { current: { scrollIntoView: vi.fn(), getBoundingClientRect: () => ({ bottom: 980 }) } as unknown as HTMLDivElement };
  vi.stubGlobal('window', fenetre); vi.stubGlobal('document', doc);
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(Date.now()), 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('MutationObserver', class { constructor(f: () => void) { mutation = f; } observe() {} disconnect() {} });
});
afterEach(async () => { await act(async () => rendu?.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); });
const monter = async () => { await act(async () => { rendu = create(createElement(Vue)); }); };

it('exige une présence continue au premier plan et ignore la bulle sous le composeur', async () => {
  await monter(); await avancer(400); expect(marquer).not.toHaveBeenCalled();
  focus = false; fenetre.dispatchEvent(new Event('blur')); await avancer(800); expect(marquer).not.toHaveBeenCalled();
  focus = true; fenetre.dispatchEvent(new Event('focus')); await avancer(500); expect(marquer).not.toHaveBeenCalled();
  await avancer(150); expect(marquer).toHaveBeenCalledExactlyOnceWith(['visible']);
});

it('signale un message hors écran et ne force pas le bas pendant la lecture de l’historique', async () => {
  await monter(); await avancer(50);
  elements.push(element('nouveau', 1100)); messages = [...messages, m('nouveau')];
  await act(async () => rendu.update(createElement(Vue))); await avancer(50);
  expect(bas.current.scrollIntoView).not.toHaveBeenCalled();
  expect(h.horsVue.bas).toEqual(['sous-composeur', 'nouveau']);
  h.allerMessage('sous-composeur'); expect(elements[1].scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
  expect(marquer).not.toHaveBeenCalled();
});

it('un échec reste visible et ne boucle pas sur le serveur ; Réessayer relance seulement le visible', async () => {
  marquer.mockResolvedValue(false);
  await monter(); await avancer(650); expect(h.echec).toBe(true); expect(marquer).toHaveBeenCalledOnce();
  await avancer(3000); expect(marquer).toHaveBeenCalledOnce();
  marquer.mockResolvedValue(true); await act(async () => h.reessayer()); await avancer(650);
  expect(marquer).toHaveBeenCalledTimes(2); expect(marquer).toHaveBeenLastCalledWith(['visible']); expect(h.echec).toBe(false);
});

it('suspend la lecture sous une modale, puis reprend à sa fermeture', async () => {
  await monter(); await avancer(400); modal = true; mutation(); await avancer(800); expect(marquer).not.toHaveBeenCalled();
  modal = false; mutation(); await avancer(650); expect(marquer).toHaveBeenCalledExactlyOnceWith(['visible']);
});
