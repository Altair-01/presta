import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

/**
 * Carte d'annonce des textes (06/11/2026, précontrôle Codex A2) : « présentée » seulement si la
 * carte est réellement à l'écran. La mesure (`measureInWindow`) est asynchrone : le test la
 * retient et la rend quand il veut, après avoir changé d'onglet ou passé l'appli en arrière-plan.
 */
type Mesure = (x: number, y: number, l: number, h: number) => void;
const source = vi.hoisted(() => ({
  focus: true,
  etat: 'active' as string,
  rappelEtat: (_e: string) => {},
  mesures: [] as Mesure[],
}));
vi.mock('react-native', () => ({
  View: 'View',
  StyleSheet: { create: (x: unknown) => x },
  Dimensions: { get: () => ({ height: 800, width: 400 }) },
  AppState: {
    get currentState() {
      return source.etat;
    },
    addEventListener: (_: string, rappel: (e: string) => void) => ((source.rappelEtat = rappel), { remove: () => {} }),
  },
}));
vi.mock('@react-navigation/native', () => ({ useIsFocused: () => source.focus }));
vi.mock('./Typo', () => ({ Typo: 'Typo' }));
vi.mock('./Button', () => ({ Button: 'Button' }));
vi.mock('../theme', () => ({ radius: {}, spacing: {}, useTheme: () => ({ c: new Proxy({}, { get: () => '#000' }) }) }));
vi.mock('../lib/langue', () => ({ langue: () => 'fr', locale: () => 'fr-FR', t: (s: string) => s }));
vi.mock('../lib/juridique', () => ({ ouvrirTexteJuridique: vi.fn() }));

import { AnnonceConditions } from './AnnonceConditions';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const annonce = { version: '0.5', titre_fr: 'T', titre_en: 'T', corps_fr: 'C', corps_en: 'C', date_effet: null };
let rendu: ReactTestRenderer;
let presentee: ReturnType<typeof vi.fn<() => void>>;

const element = (verification = 0) => createElement(AnnonceConditions, { annonce, aPresenter: true, verification, onPresentee: presentee, onFermer: () => {} });
const monter = () =>
  act(async () => {
    rendu = create(element(), {
      createNodeMock: (el) => ((el.props as { testID?: string }).testID === 'annonce-conditions' ? { measureInWindow: (cb: Mesure) => source.mesures.push(cb) } : null),
    });
  });
const rerendre = (verification = 0) => act(async () => rendu.update(element(verification)));
/** Rend toutes les mesures en attente : carte en haut de l'écran, entière. */
const repondre = () => act(async () => source.mesures.splice(0).forEach((cb) => cb(0, 100, 380, 300)));

beforeEach(() => {
  source.focus = true;
  source.etat = 'active';
  source.mesures = [];
  presentee = vi.fn<() => void>();
});
afterEach(async () => {
  await act(async () => rendu?.unmount());
});

describe('présentation réelle', () => {
  it('témoin : carte visible, onglet affiché, appli au premier plan → présentée', async () => {
    await monter();
    await repondre();
    expect(presentee).toHaveBeenCalled();
  });

  it('chargée sur un autre onglet : aucune mesure, rien de noté', async () => {
    source.focus = false;
    await monter();
    expect(source.mesures).toHaveLength(0);
    expect(presentee).not.toHaveBeenCalled();
  });

  it('mesure arrivée après le départ vers un autre onglet : ne compte pas', async () => {
    await monter();
    expect(source.mesures.length).toBeGreaterThan(0);
    source.focus = false;
    await rerendre();
    await repondre();
    expect(presentee).not.toHaveBeenCalled();
  });

  it('mesure arrivée après le passage en arrière-plan : ne compte pas', async () => {
    await monter();
    source.etat = 'background';
    await act(async () => source.rappelEtat('background'));
    await repondre();
    expect(presentee).not.toHaveBeenCalled();
  });

  it('carte hors de l’écran (moins de la moitié visible) : rien ; défilée à l’écran : présentée', async () => {
    await monter();
    await act(async () => source.mesures.splice(0).forEach((cb) => cb(0, 700, 380, 300)));
    expect(presentee).not.toHaveBeenCalled();
    await rerendre(1);
    await repondre();
    expect(presentee).toHaveBeenCalled();
  });
});
