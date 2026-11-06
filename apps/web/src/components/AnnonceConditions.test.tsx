import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

/**
 * Bandeau d'annonce des textes, file d'envoi du site (revue Codex R33-1, 06/11/2026). Les notes
 * passent par une fausse RPC que le test résout quand il veut ; la page est « visible » et, sans
 * IntersectionObserver, le bandeau est réputé à l'écran : il est noté « présentée » au montage.
 */
type Note = { pour: string; evenement: string; session: string | null; resoudre: (r: unknown) => void };
const source = vi.hoisted(() => ({ session: 'A' as string | null, notes: [] as Note[], enLigne: [] as (() => void)[] }));
vi.mock('@/lib/supabase/client', () => ({
  supabaseNavigateur: () => ({
    rpc: (_op: string, args: { pour: string; evenement: string }) =>
      new Promise((resoudre) => source.notes.push({ pour: args.pour, evenement: args.evenement, session: source.session, resoudre })),
  }),
}));
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('./Langue', () => ({ useT: () => (s: string) => s, useLangue: () => 'fr', useFormats: () => ({ locale: 'fr-FR' }) }));

import { AnnonceConditions } from './AnnonceConditions';

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  document: { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} },
  addEventListener: (type: string, f: () => void) => type === 'online' && source.enLigne.push(f),
  removeEventListener: (type: string, f: () => void) => type === 'online' && (source.enLigne = source.enLigne.filter((g) => g !== f)),
});
const annonce = { version: '0.5', titre_fr: 'T', titre_en: 'T', corps_fr: 'C', corps_en: 'C', date_effet: null };
let rendu: ReactTestRenderer;
/** Le layout remonte le bandeau à chaque compte (`key`). */
const bandeau = (profil: string) => createElement(AnnonceConditions, { key: profil, annonce, profil });
const monter = (profil: string) => act(async () => void (rendu = create(bandeau(profil), { createNodeMock: () => ({}) })));
const fermer = () => act(async () => rendu.root.findByProps({ children: 'Fermer' }).props.onClick());
const resoudre = (i: number, r: unknown) => act(async () => source.notes[i].resoudre(r));
const envoyees = () => source.notes.map((n) => `${n.pour}:${n.evenement}@${n.session}`);

beforeEach(() => {
  source.session = 'A';
  source.notes = [];
  source.enLigne = [];
});
afterEach(async () => {
  await act(async () => rendu?.unmount());
});

describe('file d’envoi du bandeau', () => {
  it('fermer pendant que « présentée » part : la fermeture part à la fin de cet envoi', async () => {
    await monter('A');
    expect(envoyees()).toEqual(['A:presentee@A']);
    await fermer();
    await resoudre(0, { error: null });
    expect(envoyees()).toEqual(['A:presentee@A', 'A:fermee@A']);
    await resoudre(1, { error: null });
    expect(source.notes).toHaveLength(2);
  });

  it('nouveau compte pendant la fin de l’envoi de l’ancien : la note de B part sous B, rien de A sous B', async () => {
    await monter('A');
    await fermer();
    // Changement de compte pendant que « présentée » de A est en vol : le bandeau est remonté.
    source.session = 'B';
    await act(async () => rendu.update(bandeau('B')));
    expect(envoyees()).toEqual(['A:presentee@A', 'B:presentee@B']);
    await resoudre(0, { error: null });
    await resoudre(1, { error: null });
    expect(envoyees()).toEqual(['A:presentee@A', 'B:presentee@B']);
    expect(source.notes.filter((n) => n.pour !== n.session)).toHaveLength(0);
  });

  it('erreur réseau : arrêt sans nouvel essai en boucle, reprise au retour du réseau', async () => {
    await monter('A');
    await fermer();
    await resoudre(0, { error: { code: 'reseau', hint: null } });
    expect(source.notes).toHaveLength(1);
    await act(async () => source.enLigne.forEach((f) => f()));
    expect(envoyees()).toEqual(['A:presentee@A', 'A:fermee@A']);
  });
});
