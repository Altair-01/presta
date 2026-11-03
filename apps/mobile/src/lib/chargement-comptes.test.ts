import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { Session } from '@supabase/supabase-js';

type Reponse = { data: unknown; error: object | null };
type Lecture = { table: string; compte?: string; resolve: (r: Reponse) => void; reject: (e: Error) => void };
const source = vi.hoisted(() => ({ session: null as Session | null, lectures: [] as Lecture[] }));
vi.mock('./useSession', () => ({ useSession: () => ({ session: source.session }) }));
vi.mock('./langue', () => ({ t: (s: string) => s }));
vi.mock('./supabase', () => ({ supabase: {
  rpc: (table: string) => new Promise((resolve, reject) => source.lectures.push({ table, compte: source.session?.user.id, resolve, reject })),
  from: (table: string) => {
    let compte: string;
    const lire = () => new Promise((resolve, reject) => source.lectures.push({ table, compte, resolve, reject }));
    const b = { select: () => b, eq: (_: string, uid: string) => { compte = uid; return b; }, single: lire, maybeSingle: lire };
    return b;
  },
} }));
import { useMonActivite } from './activite';
import { useMaFiche } from './prestataire';
import { prechargerProfil, useProfil, viderProfil } from './profil';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
const session = (id: string) => ({ user: { id } }) as Session;
async function monter<T>(hook: () => T) {
  let valeur: T;
  const vues: T[] = [];
  function Vue() { valeur = hook(); vues.push(valeur); return null; }
  await act(async () => { rendu = create(createElement(Vue)); });
  return { lire: () => valeur, vues, compte: async (id: string | null) => {
    source.session = id ? session(id) : null;
    await act(async () => { rendu.update(createElement(Vue)); });
  } };
}
const lecture = (table: string) => source.lectures.filter((l) => l.table === table).at(-1)!;
const repondre = async (l: Lecture, data: unknown, error: object | null = null) => { await act(async () => l.resolve({ data, error })); };
beforeEach(() => { source.session = session('client'); source.lectures = []; });
afterEach(async () => { await act(async () => { rendu?.unmount(); viderProfil(); }); });

describe('lectures privées lors du changement de compte', () => {
  it('C1 : le prestataire reconnecté repart inconnu, dès le premier rendu', async () => {
    const h = await monter(useMonActivite);
    await repondre(lecture('mon_activite'), null);
    await h.compte(null);
    expect(h.lire().activite).toBeNull();
    const debut = h.vues.length;
    await h.compte('prestataire');
    expect(h.vues.slice(debut).every((v) => v.activite === undefined)).toBe(true);
    await repondre(lecture('mon_activite'), { fiche: 'nouvelle' });
    expect(h.lire().activite).toEqual({ fiche: 'nouvelle' });
  });

  it('C2 : ignore l’activité d’un compte précédent, même après la nouvelle réponse', async () => {
    source.session = session('prestataire-A');
    const h = await monter(useMonActivite);
    const ancienne = lecture('mon_activite');
    await h.compte(null);
    await h.compte('client-B');
    await repondre(lecture('mon_activite'), null);
    await repondre(ancienne, { proprietaire: 'prestataire-A' });
    expect(h.lire().activite).toBeNull();
    expect(h.lire().erreur).toBe(false);
  });

  it('ignore aussi une ancienne erreur, et une réponse après démontage', async () => {
    const h = await monter(useMonActivite);
    const ancienne = lecture('mon_activite');
    await h.compte('B');
    await repondre(lecture('mon_activite'), { fiche: 'B' });
    await repondre(ancienne, null, { message: 'ancienne erreur' });
    expect(h.lire().erreur).toBe(false);
    await act(async () => h.lire().recharger());
    const tardive = lecture('mon_activite');
    const compteVues = h.vues.length;
    await act(async () => rendu.unmount());
    await repondre(tardive, { fiche: 'après démontage' });
    expect(h.vues).toHaveLength(compteVues);
  });

  it('conserve l’activité connue si son actualisation échoue, puis permet de réessayer', async () => {
    const h = await monter(useMonActivite);
    await repondre(lecture('mon_activite'), { fiche: 'A' });
    await act(async () => h.lire().recharger());
    await act(async () => lecture('mon_activite').reject(new Error('hors ligne')));
    expect(h.lire().activite).toEqual({ fiche: 'A' });
    expect(h.lire().erreur).toBe(true);
    await act(async () => h.lire().recharger());
    await repondre(lecture('mon_activite'), { fiche: 'B' });
    expect(h.lire().activite).toEqual({ fiche: 'B' });
    expect(h.lire().erreur).toBe(false);
  });

  it('C3 : une erreur de fiche ne prouve pas son absence ; seule une lecture réussie le fait', async () => {
    const h = await monter(useMaFiche);
    await repondre(lecture('prestataires'), null, { message: 'réseau' });
    expect(h.lire().fiche).toBeUndefined();
    expect(h.lire().erreur).toBe(true);
    await act(async () => h.lire().recharger());
    await repondre(lecture('prestataires'), null);
    expect(h.lire().fiche).toBeNull();
    expect(h.lire().erreur).toBe(false);
  });

  it('conserve une fiche connue sur erreur et la masque dès un changement de compte', async () => {
    const h = await monter(useMaFiche);
    await repondre(lecture('prestataires'), { id: 'A' });
    await act(async () => h.lire().recharger());
    await repondre(lecture('prestataires'), null, { message: 'réseau' });
    expect(h.lire().fiche?.id).toBe('A');
    const debut = h.vues.length;
    await h.compte('B');
    expect(h.vues.slice(debut).every((v) => v.fiche === undefined && !v.erreur)).toBe(true);
  });

  it('C4 : un rechargement explicite remplace la lecture en cours et ignore son résultat périmé', async () => {
    const h = await monter(useProfil);
    const ancienne = lecture('profils');
    await act(async () => h.lire().recharger());
    const nouvelle = lecture('profils');
    expect(nouvelle).not.toBe(ancienne);
    await repondre(nouvelle, { id: 'client', nom_complet: 'Nom modifié' });
    await repondre(ancienne, { id: 'client', nom_complet: 'Ancien nom' });
    expect(h.lire().profil?.nom_complet).toBe('Nom modifié');
  });

  it('déduplique le préchargement sans empêcher le rechargement explicite', async () => {
    const h = await monter(useProfil);
    await act(async () => { prechargerProfil('client'); prechargerProfil('client'); });
    expect(source.lectures).toHaveLength(1);
    await act(async () => h.lire().recharger());
    expect(source.lectures).toHaveLength(2);
  });

  it('expose l’erreur du profil sans inventer d’identité et permet de récupérer', async () => {
    const h = await monter(useProfil);
    await act(async () => lecture('profils').reject(new Error('hors ligne')));
    expect(h.lire().profil).toBeNull();
    expect(h.lire().erreur).toBe(true);
    await act(async () => h.lire().recharger());
    expect(h.lire().erreur).toBe(false);
    await repondre(lecture('profils'), { id: 'client', nom_complet: 'Nom connu' });
    expect(h.lire().profil?.nom_complet).toBe('Nom connu');
  });
});
