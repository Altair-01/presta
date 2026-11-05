// Régression D24-1, issue du banc indépendant de Claude : vrais écrans, réponses Supabase contrôlées.
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const donnees = vi.hoisted(() => ({ valeurs: {} as Record<string, unknown> }));
vi.mock('@/lib/supabase/client', () => { const client = ({
  rpc: async () => ({ data: { ninea_declare: false, rccm_declare: false, verifie: false } }),
  storage: { from: () => ({}) },
  from: (table: string) => {
    const resultat = donnees.valeurs[table];
    const q = { select: () => q, eq: () => q, order: () => q, maybeSingle: () => q,
      // oxlint-disable-next-line unicorn/no-thenable
      then: (ok: (x: unknown) => unknown, ko: (x: unknown) => unknown) => Promise.resolve(resultat).then(ok, ko) };
    return q;
  },
}); return { supabaseNavigateur: () => client }; });
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/components/Chargement', () => ({ Chargement: 'Chargement' }));
vi.mock('@/components/Vignette', () => ({ Vignette: 'Vignette' }));
vi.mock('@/lib/client/medias', () => ({ normaliserImage: vi.fn(), verifierPdf: vi.fn(), TYPE_PDF: 'application/pdf' }));
vi.mock('@/components/Connecte', () => ({ Connecte: ({ children }: { children: (u: { id: string }) => unknown }) => children({ id: 'a' }) }));
vi.mock('@/components/Langue', () => ({ useOutils: () => ({ locale: 'fr', t: (s: string, v?: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? k)) }) }));
import Preparation from '@/app/(site)/espace/page';
import Verification from '@/app/(site)/espace/verification/page';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let rendu: ReactTestRenderer | undefined;
const texte = () => JSON.stringify(rendu!.toJSON());
beforeEach(() => {
  // Fiche vérifiée puis renommée : le déclencheur prestataires_revalider_si_identite_change remet verifie à false,
  // sans toucher verifications.statut, qui reste 'validee' (dossier_modifiable() = false).
  donnees.valeurs = {
    prestataires: { data: { id: 'fiche-a', verifie: false } }, prestations: { count: 1 }, disponibilites_hebdo: { count: 1 },
    verifications: { data: { statut: 'validee' } }, pieces_verification: { data: [] },
  };
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
});
afterEach(async () => { await act(async () => rendu?.unmount()); rendu = undefined; vi.unstubAllGlobals(); });

it('D24-1 : préparation neutre, sans fausse prochaine étape de vérification', async () => {
  await act(async () => { rendu = create(createElement(Preparation)); });
  expect(texte()).not.toContain('Continuer : Vérification');
  expect(texte()).toContain('Vérification à clarifier');
  expect(texte()).not.toContain('À compléter');
  expect(texte()).toContain('Fiche non visible des clients');
});

it('D24-1 : la page de vérification explique le décalage sans annoncer une visibilité ni un envoi', async () => {
  await act(async () => { rendu = create(createElement(Verification)); });
  expect(texte()).toContain('Vérification à clarifier');
  expect(rendu!.root.findAllByType('a').some((n) => n.props.href === 'mailto:contact@prestakonnect.com')).toBe(true);
  expect(texte()).not.toContain('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.');
  expect(texte()).not.toContain('Envoyer à l’équipe');
  expect(texte()).not.toContain('Renvoyer le dossier');
});

it('un badge réellement vérifié reste vérifié même sans dossier lu', async () => {
  donnees.valeurs.prestataires = { data: { id: 'fiche-a', verifie: true } };
  donnees.valeurs.verifications = { data: null };
  await act(async () => { rendu = create(createElement(Verification)); });
  expect(texte()).toContain('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.');
  expect(texte()).not.toContain('Envoyer à l’équipe');
});
it('un vrai brouillon non vérifié conserve son parcours de dépôt', async () => {
  donnees.valeurs.verifications = { data: { statut: 'brouillon' } };
  await act(async () => { rendu = create(createElement(Verification)); });
  expect(texte()).toContain('À compléter');
  expect(texte()).toContain('Envoyer à l’équipe');
  expect(texte()).not.toContain('Vérification à clarifier');
});
