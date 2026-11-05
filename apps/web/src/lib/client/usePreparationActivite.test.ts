import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const donnees = vi.hoisted(() => ({ compte: 'a', appels: [] as string[], valeurs: {} as Record<string, unknown> }));
vi.mock('@/lib/supabase/client', () => ({ supabaseNavigateur: () => ({ from: (table: string) => {
  donnees.appels.push(table);
  const resultat = donnees.valeurs[table];
  const q = { select: () => q, eq: () => q, maybeSingle: () => q,
    // Le client PostgREST expose volontairement cette interface attendable.
    // oxlint-disable-next-line unicorn/no-thenable
    then: (ok: (x: unknown) => unknown, ko: (x: unknown) => unknown) => Promise.resolve(resultat).then(ok, ko) };
  return q;
} }) }));
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/components/Chargement', () => ({ Chargement: 'Chargement' }));
vi.mock('@/components/Connecte', () => ({ Connecte: ({ children }: { children: (u: { id: string }) => unknown }) => children({ id: donnees.compte }) }));
vi.mock('@/components/Langue', () => ({ useOutils: () => ({ t: (s: string, v?: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? k)) }) }));
import Page from '@/app/(site)/espace/page';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer;
let doc: EventTarget;
const texte = () => JSON.stringify(rendu.toJSON());
const monter = async () => { await act(async () => { rendu = create(createElement(Page)); }); };
beforeEach(() => {
  donnees.compte = 'a'; donnees.appels = [];
  donnees.valeurs = { prestataires: { data: { id: 'fiche-a', verifie: false } }, prestations: { count: 1 }, disponibilites_hebdo: { count: 1 }, verifications: { data: null } };
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' }); vi.stubGlobal('document', doc);
});
afterEach(async () => { await act(async () => rendu?.unmount()); vi.unstubAllGlobals(); });

it('sans fiche réellement lue, la création est la seule prochaine étape', async () => {
  donnees.valeurs.prestataires = { data: null }; await monter();
  expect(texte()).toContain('Continuer : Ma fiche'); expect(texte()).toContain('0 sur 4');
  expect(donnees.appels).toEqual(['prestataires']);
  expect(rendu.root.findAllByType('li').filter((n) => n.props.className.includes('bloque'))).toHaveLength(3);
});
it('une lecture de fiche ratée ne se transforme pas en création', async () => {
  donnees.valeurs.prestataires = { error: {} }; await monter();
  expect(texte()).toContain('Impossible de charger'); expect(texte()).not.toContain('Continuer');
});
it('D1 : dossier inconnu ne vaut pas À compléter et ne propose pas Vérification', async () => {
  donnees.valeurs.verifications = { error: {} }; await monter();
  expect(texte()).toContain('Lecture impossible'); expect(texte()).not.toContain('À compléter'); expect(texte()).not.toContain('Continuer : Vérification');
  expect(texte()).toContain('3 sur 4');
});
it('un dossier soumis reste chez l’équipe, les horaires sans lignes restent conseillés', async () => {
  donnees.valeurs.verifications = { data: { statut: 'soumise' } }; donnees.valeurs.disponibilites_hebdo = { count: 0 }; await monter();
  expect(texte()).toContain('En cours d’examen'); expect(texte()).toContain('Continuer : Mes disponibilités'); expect(texte()).not.toContain('Votre activité est en place');
});
it('le champ verifie fait foi, un dossier validee seul ne publie pas la fiche', async () => {
  donnees.valeurs.verifications = { data: { statut: 'validee' } }; await monter();
  expect(texte()).toContain('Fiche non visible'); expect(texte()).toContain('Vérification à clarifier');
  expect(texte()).not.toContain('Continuer : Vérification');
  donnees.valeurs.prestataires = { data: { id: 'fiche-a', verifie: true } };
  await act(async () => { doc.dispatchEvent(new Event('visibilitychange')); });
  expect(texte()).toContain('Votre activité est en place'); expect(texte()).not.toContain('Fiche non visible');
});
it('un retour en échec conserve les nombres connus et annonce la lecture ratée', async () => {
  await monter(); donnees.valeurs.prestations = { error: {} }; donnees.valeurs.disponibilites_hebdo = { error: {} };
  await act(async () => { doc.dispatchEvent(new Event('visibilitychange')); });
  expect(texte()).toContain('1 active'); expect(texte()).toContain('Horaires publiés'); expect(texte()).toContain('Certaines informations');
});
it('une réponse tardive d’un autre compte ne remplace pas sa préparation', async () => {
  let terminer!: (v: unknown) => void;
  donnees.valeurs.prestataires = new Promise((ok) => { terminer = ok; }); await monter();
  donnees.compte = 'b'; donnees.valeurs.prestataires = { data: null };
  await act(async () => rendu.update(createElement(Page)));
  await act(async () => terminer({ data: { id: 'fiche-a', verifie: true } }));
  expect(texte()).toContain('Continuer : Ma fiche'); expect(texte()).not.toContain('Votre activité est en place');
});
