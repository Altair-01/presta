import { describe, expect, it } from 'vitest';
import { adresseMesuree, reduireEnvoi } from './mesure';

describe('mesure d’audience : adresses réduites à leur modèle', () => {
  it('identifiants remplacés, paramètres et ancre retirés', () => {
    expect(adresseMesuree('https://prestakonnect.com/prestataires/3f2b8c1e-1111-4222-8333-444455556666?date=2026-10-08#avis')).toBe(
      'https://prestakonnect.com/prestataires/[id]',
    );
  });
  it('l’adresse lisible d’une fiche est réduite aussi', () => {
    expect(adresseMesuree('https://prestakonnect.com/prestataires/salon-jeri-dakar')).toBe('https://prestakonnect.com/prestataires/[fiche]');
    expect(adresseMesuree('https://prestakonnect.com/en/prestataires/salon-jeri-dakar/reserver')).toBe(
      'https://prestakonnect.com/en/prestataires/[fiche]/reserver',
    );
    expect(adresseMesuree('https://prestakonnect.com/dakar/coiffeuse')).toBe('https://prestakonnect.com/dakar/coiffeuse');
  });
  it('l’administration n’est jamais mesurée', () => {
    expect(adresseMesuree('https://prestakonnect.com/admin/utilisateurs')).toBeNull();
    expect(reduireEnvoi({ url: 'https://prestakonnect.com/admin' })).toBeNull();
  });
  it('adresse illisible : rien n’est envoyé', () => {
    expect(adresseMesuree('pas une adresse')).toBeNull();
  });
});
