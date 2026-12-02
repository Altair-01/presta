import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { Session } from '@supabase/supabase-js';
import type { Message } from '@presta/types';

type Reponse = { data?: Message[]; error: object | null };
type Lecture = { resolve: (r: Reponse) => void; reject: (e: Error) => void };
type MiseAJour = { ids: string[]; conversation?: string; resolve: (r: Reponse) => void };
const source = vi.hoisted(() => ({
  uid: 'client', conversation: 'A', lectures: [] as Lecture[], misesAJour: [] as MiseAJour[],
  canaux: [] as Array<(e: { eventType: string; new: Message }) => void>,
}));
vi.mock('./useSession', () => ({ useSession: () => ({ session: { user: { id: source.uid } } as Session }) }));
vi.mock('./langue', () => ({ t: (s: string) => s, fcfa: String }));
vi.mock('./canal', () => ({ useNomCanal: () => 'fil-test' }));
vi.mock('./reservations', () => ({ chargerReservations: vi.fn() }));
vi.mock('./supabase', () => ({ supabase: {
  from: () => {
    let conversation: string | undefined;
    let ids: string[] = [];
    const b = {
      select: () => b, update: () => b, order: () => b, is: () => b,
      eq: (k: string, v: string) => { if (k === 'conversation_id') conversation = v; return b; },
      in: (_k: string, v: string[]) => { ids = v; return b; },
      limit: () => new Promise<Reponse>((resolve, reject) => source.lectures.push({ resolve, reject })),
      neq: () => new Promise<Reponse>((resolve) => source.misesAJour.push({ ids, conversation, resolve })),
    };
    return b;
  },
  channel: () => {
    const c = { on: (_type: string, _filtre: unknown, rappel: (e: { eventType: string; new: Message }) => void) => {
      source.canaux.push(rappel); return c;
    }, subscribe: () => c };
    return c;
  }, removeChannel: vi.fn(),
} }));
import { useFil } from './messagerie';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
const message = (id: string, auteur = 'prestataire') => ({ id, auteur_id: auteur, conversation_id: source.conversation,
  created_at: '2026-11-04T10:00:00Z', lu_le: null, type: 'texte', contenu: id }) as Message;
async function monter() {
  let valeur: ReturnType<typeof useFil>;
  const vues: Array<ReturnType<typeof useFil>> = [];
  function Vue() {
    const lecture = useFil(source.conversation);
    useLayoutEffect(() => { valeur = lecture; vues.push(lecture); });
    return null;
  }
  await act(async () => { rendu = create(createElement(Vue)); });
  return { lire: () => valeur, vues, changer: async (uid: string, conversation: string) => {
    source.uid = uid; source.conversation = conversation;
    await act(async () => rendu.update(createElement(Vue)));
  } };
}
async function repondre(data: Message[], index = source.lectures.length - 1) {
  await act(async () => source.lectures[index].resolve({ data, error: null }));
}
beforeEach(() => { source.uid = 'client'; source.conversation = 'A'; source.lectures = []; source.misesAJour = []; source.canaux = []; });
afterEach(async () => { await act(async () => rendu?.unmount()); });

describe('lecture des messages visibles', () => {
  it('ne marque lu ni le chargement du fil ni un INSERT reçu hors écran', async () => {
    const h = await monter(); await repondre([message('ancien')]);
    await act(async () => source.canaux[0]({ eventType: 'INSERT', new: message('nouveau') }));
    expect(h.lire().messages?.map((m) => m.id)).toEqual(['ancien', 'nouveau']);
    expect(source.misesAJour).toHaveLength(0);
    expect(h.lire().messages?.every((m) => !m.lu_le)).toBe(true);
  });
  it('ne confirme que les IDs reçus réellement visibles, jamais tout le fil ni ses propres messages', async () => {
    const h = await monter(); await repondre([message('recu'), message('hors-ecran'), message('de-moi', 'client')]);
    let attente: Promise<void>;
    await act(async () => { attente = h.lire().marquerLus(['recu', 'de-moi', 'inconnu']); });
    expect(source.misesAJour.map((m) => ({ ids: m.ids, conversation: m.conversation }))).toEqual([{ ids: ['recu'], conversation: 'A' }]);
    await act(async () => { source.misesAJour[0].resolve({ error: null }); await attente; });
    expect(h.lire().messages?.find((m) => m.id === 'recu')?.lu_le).toBeTruthy();
    expect(h.lire().messages?.find((m) => m.id === 'hors-ecran')?.lu_le).toBeNull();
  });
  it('déduplique les confirmations en cours et permet un nouvel essai après échec', async () => {
    const h = await monter(); await repondre([message('recu')]);
    const a = h.lire().marquerLus(['recu']); await h.lire().marquerLus(['recu']);
    expect(source.misesAJour).toHaveLength(1);
    await act(async () => { source.misesAJour[0].resolve({ error: { message: 'hors ligne' } }); await a; });
    expect(h.lire().messages?.[0].lu_le).toBeNull();
    const b = h.lire().marquerLus(['recu']);
    expect(source.misesAJour).toHaveLength(2);
    await act(async () => { source.misesAJour[1].resolve({ error: null }); await b; });
  });
  it('ne perd pas un INSERT reçu avant la réponse de chargement initiale', async () => {
    const h = await monter();
    await act(async () => source.canaux[0]({ eventType: 'INSERT', new: message('B') }));
    await repondre([message('A')]);
    expect(h.lire().messages?.map((m) => m.id)).toEqual(['A', 'B']);
  });
  it('ignore lecture et temps réel tardifs après changement de compte et de conversation', async () => {
    const h = await monter(); const ancienCanal = source.canaux[0];
    const avant = h.vues.length; await h.changer('autre-compte', 'B');
    expect(h.vues.slice(avant).every((v) => v.messages === null)).toBe(true);
    await repondre([message('B')]);
    await repondre([message('ancien')], 0);
    await act(async () => ancienCanal({ eventType: 'INSERT', new: message('tardif') }));
    expect(h.lire().messages?.map((m) => m.id)).toEqual(['B']);
  });
  it('n’applique pas un accusé tardif à un autre compte', async () => {
    const h = await monter(); await repondre([message('ancien')]); const attente = h.lire().marquerLus(['ancien']);
    await h.changer('autre-compte', 'B'); await repondre([message('nouveau')]);
    await act(async () => { source.misesAJour[0].resolve({ error: null }); await attente; });
    expect(h.lire().messages?.[0].id).toBe('nouveau'); expect(h.lire().messages?.[0].lu_le).toBeNull();
  });
  it('expose l’erreur d’un chargement rejeté au lieu d’une liste vide', async () => {
    const h = await monter(); await act(async () => source.lectures[0].reject(new Error('réseau')));
    expect(h.lire().echec).toBe(true); expect(h.lire().messages).toBeNull();
  });
});
