import { afterEach, describe, expect, it } from 'vitest';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { garderBrouillonFil, lireBrouillonFil, viderBrouillonsFil } from './brouillons-fil';
import { creerEtatSession } from './etat-session';
afterEach(viderBrouillonsFil);
describe('brouillons privés des conversations', () => {
  it('garde les conversations séparées et ne présente rien au compte suivant', () => {
    garderBrouillonFil('client', 'A', 'brouillon A'); garderBrouillonFil('client', 'B', 'brouillon B');
    expect(lireBrouillonFil('client', 'A')).toBe('brouillon A');
    expect(lireBrouillonFil('client', 'B')).toBe('brouillon B');
    expect(lireBrouillonFil('prestataire', 'A')).toBe('');
    garderBrouillonFil('client', 'A', ''); expect(lireBrouillonFil('client', 'A')).toBe('');
  });
  it('efface à la déconnexion, pas au renouvellement du jeton du même compte', () => {
    let emettre: (e: AuthChangeEvent, s: Session | null) => void = () => { throw new Error('Source non initialisée'); };
    const etat = creerEtatSession({ onAuthStateChange: (cb) => { emettre = cb; return { data: { subscription: { unsubscribe() {} } } }; } }, viderBrouillonsFil);
    const session = { user: { id: 'client' } } as Session;
    emettre('SIGNED_IN', session); garderBrouillonFil('client', 'A', 'brouillon');
    emettre('TOKEN_REFRESHED', session); expect(lireBrouillonFil('client', 'A')).toBe('brouillon');
    emettre('SIGNED_OUT', null); expect(lireBrouillonFil('client', 'A')).toBe(''); etat.arreter();
  });
});
