import { describe, expect, it } from 'vitest';
import { pageConstruction, resteOuvert } from './construction';

describe('site en construction', () => {
  it('ferme les pages publiques', () => {
    for (const c of ['/', '/recherche', '/prestataires/salon-jeri-dakar', '/en', '/services/beaute', '/compte', '/espace/fiche', '/inscription']) {
      expect(resteOuvert(c), c).toBe(false);
    }
  });
  it('laisse ouvert ce dont l’application et l’équipe ont besoin', () => {
    for (const c of ['/api/sante', '/auth/callback', '/admin', '/admin/prestataires', '/connexion', '/mot-de-passe-oublie',
      '/nouveau-mot-de-passe', '/compte/telephone', '/conditions', '/confidentialite', '/mentions-legales']) {
      expect(resteOuvert(c), c).toBe(true);
    }
  });
  it('ne confond pas un préfixe', () => {
    expect(resteOuvert('/administration')).toBe(false);
    expect(resteOuvert('/conditionsx')).toBe(false);
  });
  it('parle la langue du visiteur, sans script', () => {
    expect(pageConstruction('fr')).toContain('en construction');
    expect(pageConstruction('en')).toContain('under construction');
    expect(pageConstruction('fr')).not.toContain('<script');
  });
});
