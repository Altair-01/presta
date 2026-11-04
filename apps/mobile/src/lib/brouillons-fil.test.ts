import { afterEach, describe, expect, it } from 'vitest';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { apresEnvoiBrouillonFil, garderBrouillonFil, lireBrouillonFil, viderBrouillonsFil } from './brouillons-fil';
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
  it('fin d’envoi : garde la suite tapée pendant l’attente, dans le seul fil envoyé', () => {
    garderBrouillonFil('client', 'A', 'Bonjour'); garderBrouillonFil('client', 'B', 'autre fil');
    const finir = apresEnvoiBrouillonFil('client', 'A');
    garderBrouillonFil('client', 'A', 'Bonjour  et la suite');
    finir('Bonjour');
    expect(lireBrouillonFil('client', 'A')).toBe('et la suite');
    expect(lireBrouillonFil('client', 'B')).toBe('autre fil');
  });
  it('fin d’envoi : vide le brouillon si rien n’a été tapé, même écran fermé', () => {
    garderBrouillonFil('client', 'A', 'Bonjour');
    const finir = apresEnvoiBrouillonFil('client', 'A');
    finir('Bonjour');
    expect(lireBrouillonFil('client', 'A')).toBe('');
  });
  it('fin d’envoi : champ remplacé pendant l’attente, rien n’est coupé', () => {
    garderBrouillonFil('client', 'A', 'Bonjour');
    const finir = apresEnvoiBrouillonFil('client', 'A');
    garderBrouillonFil('client', 'A', 'Autre chose');
    finir('Bonjour');
    expect(lireBrouillonFil('client', 'A')).toBe('Autre chose');
  });
  it('fin d’envoi après déconnexion : ne restaure rien, même après reconnexion du compte', () => {
    garderBrouillonFil('client', 'A', 'Bonjour');
    const finir = apresEnvoiBrouillonFil('client', 'A');
    garderBrouillonFil('client', 'A', 'Bonjour suite privée');
    viderBrouillonsFil();
    finir('Bonjour');
    expect(lireBrouillonFil('client', 'A')).toBe('');
    garderBrouillonFil('client', 'A', 'Bonjour encore');
    finir('Bonjour');
    expect(lireBrouillonFil('client', 'A')).toBe('Bonjour encore');
  });
});
