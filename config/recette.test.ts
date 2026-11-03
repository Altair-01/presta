import { describe, expect, it } from 'vitest';
import { REF_PRODUCTION, validerRecette } from './recette';

const local = { SUPABASE_URL: 'http://127.0.0.1:55421', SUPABASE_ANON_KEY: 'cle-fictive' };
describe('séparation de la recette', () => {
  it('accepte le banc dédié et ne reprend aucun projet EAS implicite', () => {
    expect(validerRecette(local)).toMatchObject({ supabaseUrl: local.SUPABASE_URL, easProjectId: undefined });
  });
  it('refuse la production même si la référence est renseignée explicitement', () => {
    expect(() => validerRecette({ ...local, SUPABASE_URL: `https://${REF_PRODUCTION}.supabase.co`, PRESTA_RECETTE_REF: REF_PRODUCTION })).toThrow(/production/);
  });
  it('refuse la base locale partagée existante', () => {
    expect(() => validerRecette({ ...local, SUPABASE_URL: 'http://127.0.0.1:54321' })).toThrow(/55421/);
  });
  it('refuse une autre base cloud qui ne correspond pas à la référence approuvée', () => {
    expect(() => validerRecette({ ...local, SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', PRESTA_RECETTE_REF: 'tsrqponmlkjihgfedcba' })).toThrow(/référence/);
  });
  it('accepte une cible cloud approuvée en HTTPS', () => {
    expect(validerRecette({ ...local, SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', PRESTA_RECETTE_REF: 'abcdefghijklmnopqrst' }).supabaseUrl).toBe('https://abcdefghijklmnopqrst.supabase.co');
  });
  it('refuse une clé service_role, y compris dans un JWT historique', () => {
    const jwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role: 'service_role' }))}.fictif`;
    expect(() => validerRecette({ ...local, SUPABASE_ANON_KEY: jwt })).toThrow(/anon/);
    expect(() => validerRecette({ ...local, SUPABASE_ANON_KEY: 'sb_secret_fictive' })).toThrow(/privilégiée/);
  });
  it('refuse de réutiliser le projet EAS de production', () => {
    expect(() => validerRecette({ ...local, PRESTA_EAS_PROJECT_ID: 'e5a119ff-d034-4da7-a1bf-79655459ff71' })).toThrow(/distinct/);
  });
  it('exige un projet EAS explicite pour une build cloud', () => {
    expect(() => validerRecette({ ...local, EAS_BUILD: 'true' })).toThrow(/cloud/);
  });
});
