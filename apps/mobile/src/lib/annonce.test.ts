import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

/**
 * Annonce des textes, hook mobile (06/11/2026) : changement de compte et réponses tardives
 * (précontrôle Codex, A1), notes rattachées à leur compte. Lectures et notes passent par une
 * fausse RPC que le test résout dans l'ordre qu'il veut ; ni réseau ni appareil.
 */
type Lecture = { uid: string | null; resoudre: (r: unknown) => void };
type Note = { pour: string; evenement: string; uid: string | null; resoudre: (r: unknown) => void };
const source = vi.hoisted(() => ({
  uid: 'A' as string | null,
  lectures: [] as Lecture[],
  notes: [] as Note[],
  premierPlan: (_etat: string) => {},
}));
vi.mock('./useSession', () => ({ useSession: () => ({ session: source.uid ? { user: { id: source.uid } } : null }) }));
vi.mock('./supabase', () => ({
  supabase: {
    rpc: (op: string, args: { pour: string; evenement: string }) =>
      new Promise((resoudre) => {
        if (op === 'mon_annonce_conditions') source.lectures.push({ uid: source.uid, resoudre });
        else source.notes.push({ pour: args.pour, evenement: args.evenement, uid: source.uid, resoudre });
      }),
  },
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: (_: string, rappel: (e: string) => void) => ((source.premierPlan = rappel), { remove: vi.fn() }) },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { ios: { buildNumber: '30' } } } }));

import { useAnnonceConditions } from './annonce';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const annonce = (titre: string, echeance: { date_effet?: string | null; delai_jours?: number | null } = {}) => ({ version: '0.5', titre_fr: titre, titre_en: titre, corps_fr: titre, corps_en: titre, date_effet: null, delai_jours: null, date_version: '2026-11-05', presentee_le: null, ...echeance });
let rendu: ReactTestRenderer;
let h: ReturnType<typeof useAnnonceConditions>;
function Vue() {
  const valeur = useAnnonceConditions();
  // Relu par le test après chaque rendu (act vide les effets).
  useEffect(() => {
    h = valeur;
  });
  return null;
}
const monter = () => act(async () => void (rendu = create(createElement(Vue))));
const changerDeCompte = (uid: string | null) => act(async () => ((source.uid = uid), rendu.update(createElement(Vue))));
const repondre = (i: number, titre: string | null) =>
  act(async () => source.lectures[i].resoudre({ data: titre ? [annonce(titre)] : [], error: null }));

beforeEach(() => {
  source.uid = 'A';
  source.lectures = [];
  source.notes = [];
});
afterEach(async () => {
  await act(async () => rendu?.unmount());
});

describe('changement de compte', () => {
  it('témoin : la réponse du compte courant affiche son annonce', async () => {
    await monter();
    await repondre(0, 'A');
    expect(h.annonce?.titre_fr).toBe('A');
  });

  it('une réponse tardive de A ne remplace pas celle de B', async () => {
    await monter();
    await changerDeCompte('B');
    expect(source.lectures.map((l) => l.uid)).toEqual(['A', 'B']);
    await repondre(1, 'B');
    await repondre(0, 'A');
    expect(h.annonce?.titre_fr).toBe('B');
  });

  it('une réponse tardive après déconnexion ne rétablit pas l’annonce', async () => {
    await monter();
    await changerDeCompte(null);
    await repondre(0, 'A');
    expect(h.annonce).toBeNull();
  });

  it('A → B → A : seule la dernière lecture de A compte', async () => {
    await monter();
    await changerDeCompte('B');
    await changerDeCompte('A');
    await repondre(2, 'A récent');
    await repondre(0, 'A ancien');
    await repondre(1, 'B');
    expect(h.annonce?.titre_fr).toBe('A récent');
  });

  it('une note en attente de A ne part jamais sous la session de B', async () => {
    await monter();
    await repondre(0, 'A');
    await act(async () => h.presenter());
    // Hors ligne : l'envoi de A échoue, la note reste en attente.
    await act(async () => source.notes[0].resoudre({ error: { code: 'reseau', hint: null } }));
    await changerDeCompte('B');
    await repondre(1, 'B');
    // Retour au premier plan sous B : seule une note de B peut partir.
    await act(async () => source.premierPlan('active'));
    expect(source.notes.filter((n) => n.pour === 'A' && n.uid === 'B')).toHaveLength(0);
  });
});

describe('présentation', () => {
  it('rien n’est noté au chargement : seul presenter() note, et une seule fois', async () => {
    await monter();
    await repondre(0, 'A');
    expect(source.notes).toHaveLength(0);
    expect(h.aPresenter).toBe(true);
    await act(async () => h.presenter());
    await act(async () => h.presenter());
    expect(source.notes.map((n) => `${n.pour}:${n.evenement}`)).toEqual(['A:presentee']);
    expect(h.aPresenter).toBe(false);
  });

  it('fermer retire l’annonce et note « fermée », jamais « acceptée »', async () => {
    await monter();
    await repondre(0, 'A');
    await act(async () => h.fermer());
    expect(h.annonce).toBeNull();
    expect(source.notes.map((n) => n.evenement)).toEqual(['fermee']);
  });
});

describe('file d’envoi (revue Codex R33-1)', () => {
  const envoyees = () => source.notes.map((n) => `${n.pour}:${n.evenement}@${n.uid}`);

  it('fermer pendant que « présentée » part : la fermeture part à la fin de cet envoi', async () => {
    await monter();
    await repondre(0, 'A');
    await act(async () => h.presenter());
    await act(async () => h.fermer());
    expect(envoyees()).toEqual(['A:presentee@A']);
    await act(async () => source.notes[0].resoudre({ error: null }));
    expect(envoyees()).toEqual(['A:presentee@A', 'A:fermee@A']);
    await act(async () => source.notes[1].resoudre({ error: null }));
    expect(source.notes).toHaveLength(2);
  });

  it('note de B ajoutée pendant la fin de l’envoi de A : elle part sous B, et rien de A sous B', async () => {
    await monter();
    await repondre(0, 'A');
    await act(async () => h.presenter());
    await changerDeCompte('B');
    await repondre(1, 'B');
    await act(async () => h.presenter());
    expect(envoyees()).toEqual(['A:presentee@A']);
    await act(async () => source.notes[0].resoudre({ error: null }));
    expect(envoyees()).toEqual(['A:presentee@A', 'B:presentee@B']);
    expect(source.notes.filter((n) => n.pour !== n.uid)).toHaveLength(0);
  });

  it('erreur réseau pendant que la fermeture attend : arrêt, puis reprise au premier plan', async () => {
    await monter();
    await repondre(0, 'A');
    await act(async () => h.presenter());
    await act(async () => h.fermer());
    await act(async () => source.notes[0].resoudre({ error: { code: 'reseau', hint: null } }));
    // Pas de nouvel essai en boucle : la fermeture attend le retour au premier plan.
    expect(source.notes).toHaveLength(1);
    await act(async () => source.premierPlan('active'));
    expect(envoyees()).toEqual(['A:presentee@A', 'A:fermee@A']);
  });
});

describe('date d’effet (revue du 06/11/2026)', () => {
  const lire = (i: number, echeance: { date_effet?: string | null; delai_jours?: number | null }) =>
    act(async () => source.lectures[i].resoudre({ data: [annonce('A', echeance)], error: null }));

  it('délai relatif, chargée avant minuit à Dakar et présentée après : pas de date, puis celle du serveur', async () => {
    await monter();
    // Lue à 23 h 59 : présentation pas encore enregistrée, le serveur ne rend que le délai.
    await lire(0, { delai_jours: 15 });
    expect(h.annonce).toMatchObject({ date_effet: null, delai_jours: 15 });
    await act(async () => h.presenter());
    // Enregistrée à 0 h 00 01 : la note rend le 22 novembre.
    await act(async () => source.notes[0].resoudre({ data: '2026-11-22', error: null }));
    expect(h.annonce?.date_effet).toBe('2026-11-22');
  });

  it('note en échec : la date reste inconnue, le délai seul', async () => {
    await monter();
    await lire(0, { delai_jours: 15 });
    await act(async () => h.presenter());
    await act(async () => source.notes[0].resoudre({ error: { code: 'reseau', hint: null } }));
    expect(h.annonce).toMatchObject({ date_effet: null, delai_jours: 15 });
  });

  it('date confirmée pour A, arrivée après le passage à B : l’annonce de B n’est pas touchée', async () => {
    await monter();
    await lire(0, { delai_jours: 15 });
    await act(async () => h.presenter());
    await changerDeCompte('B');
    await lire(1, { delai_jours: 15 });
    await act(async () => source.notes[0].resoudre({ data: '2026-11-22', error: null }));
    expect(h.annonce?.date_effet).toBeNull();
  });

  it('date fixe : annoncée avant la présentation, inchangée après', async () => {
    await monter();
    await lire(0, { date_effet: '2026-11-30' });
    expect(h.annonce?.date_effet).toBe('2026-11-30');
    await act(async () => h.presenter());
    await act(async () => source.notes[0].resoudre({ data: '2026-11-30', error: null }));
    expect(h.annonce?.date_effet).toBe('2026-11-30');
  });
});

// Revue Codex R33-3 (recontrole-pr33-8a0f803/lecture-tardive), repris tel quel.
describe('lecture commencée avant la confirmation de la note', () => {
  const lireSansDate = (i: number) =>
    act(async () => source.lectures[i].resoudre({
      data: [annonce('A', { delai_jours: 15 })],
      error: null,
    }));

  it('une lecture de premier plan périmée ne retire pas la date confirmée', async () => {
    await monter();
    await lireSansDate(0);
    await act(async () => h.presenter());
    expect(source.notes).toHaveLength(1);

    // La lecture démarre alors que la présentation est encore en cours.
    await act(async () => source.premierPlan('active'));
    expect(source.lectures).toHaveLength(2);
    await act(async () => source.notes[0].resoudre({ data: '2026-11-22', error: null }));
    expect(h.annonce?.date_effet).toBe('2026-11-22');

    // La lecture a vu le serveur avant la présentation, mais arrive après sa confirmation.
    await lireSansDate(1);
    expect(h.annonce?.date_effet).toBe('2026-11-22');
  });

  it('une lecture de premier plan périmée ne rouvre pas une annonce fermée', async () => {
    await monter();
    await lireSansDate(0);
    await act(async () => h.fermer());
    expect(h.annonce).toBeNull();
    await act(async () => source.premierPlan('active'));
    expect(source.lectures).toHaveLength(2);
    await act(async () => source.notes[0].resoudre({ data: '2026-11-22', error: null }));
    await lireSansDate(1);
    expect(h.annonce).toBeNull();
  });
});
