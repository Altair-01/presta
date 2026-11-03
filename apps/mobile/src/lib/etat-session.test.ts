import { describe, expect, it } from 'vitest';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { creerEtatSession } from './etat-session';

function sourceFictive() {
  let rappel: (evenement: AuthChangeEvent, session: Session | null) => void = () => {};
  let arrete = false;
  let abonnements = 0;
  return {
    onAuthStateChange: (suivre: typeof rappel) => {
      rappel = suivre;
      abonnements += 1;
      return { data: { subscription: { unsubscribe: () => { arrete = true; } } } };
    },
    emettre: (evenement: AuthChangeEvent, session: Session | null) => rappel(evenement, session),
    arrete: () => arrete,
    abonnements: () => abonnements,
  };
}

// Seul l'identifiant est utile ici : aucun jeton ni identifiant de connexion réel.
const sessionFictive = (id: string) => ({ user: { id } }) as Session;

describe('session partagée entre les onglets', () => {
  it('attend la restauration initiale et garde un snapshot stable entre deux événements', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    const avant = etat.lire();
    expect(avant).toEqual({ session: null, loading: true });
    expect(etat.lire()).toBe(avant);
    source.emettre('INITIAL_SESSION', sessionFictive('client'));
    expect(etat.lire()).toEqual({ session: sessionFictive('client'), loading: false });
    expect(etat.lire()).not.toBe(avant);
    expect(etat.lire()).toBe(etat.lire());
    etat.arreter();
  });

  it('un nouvel écran lit la session déjà restaurée sans nouvel abonnement Supabase', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    source.emettre('INITIAL_SESSION', sessionFictive('client'));
    const quitter = etat.suivre(() => {});
    expect(etat.lire().session?.user.id).toBe('client');
    expect(etat.lire().loading).toBe(false);
    quitter();
    const quitterAutre = etat.suivre(() => {});
    expect(etat.lire().session?.user.id).toBe('client');
    expect(source.abonnements()).toBe(1);
    quitterAutre();
    etat.arreter();
  });

  it('distingue une restauration terminée sans compte d’une session encore inconnue', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    source.emettre('INITIAL_SESSION', null);
    expect(etat.lire()).toEqual({ session: null, loading: false });
    etat.arreter();
  });

  it('notifie toutes les vues à la déconnexion puis au changement de compte', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    source.emettre('INITIAL_SESSION', sessionFictive('client'));
    const vus: Array<string | null> = [];
    const quitter = etat.suivre(() => vus.push(etat.lire().session?.user.id ?? null));
    source.emettre('SIGNED_OUT', null);
    expect(etat.lire().session).toBeNull();
    source.emettre('SIGNED_IN', sessionFictive('prestataire'));
    expect(vus).toEqual([null, 'prestataire']);
    expect(etat.lire().session?.user.id).toBe('prestataire');
    quitter();
    etat.arreter();
  });

  it('actualise la session après renouvellement sans réafficher le chargement', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    source.emettre('INITIAL_SESSION', sessionFictive('client'));
    const suivante = sessionFictive('client');
    source.emettre('TOKEN_REFRESHED', suivante);
    expect(etat.lire()).toEqual({ session: suivante, loading: false });
    expect(etat.lire().session).toBe(suivante);
    etat.arreter();
  });

  it('ne rappelle pas une vue démontée et ignore un événement après arrêt du suivi', () => {
    const source = sourceFictive();
    const etat = creerEtatSession(source);
    let appels = 0;
    const quitter = etat.suivre(() => { appels += 1; });
    quitter();
    source.emettre('INITIAL_SESSION', sessionFictive('client'));
    expect(appels).toBe(0);
    expect(etat.lire().session?.user.id).toBe('client');
    etat.arreter();
    const avant = etat.lire();
    source.emettre('SIGNED_IN', sessionFictive('autre'));
    expect(source.arrete()).toBe(true);
    expect(etat.lire()).toBe(avant);
  });
});
