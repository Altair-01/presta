import { describe, expect, it } from 'vitest';
import { adresseTexteJuridique, langueTexteJuridique, VERSION_PRECEDENTE, type TexteJuridique } from './juridique';

describe('langue des textes ouverts depuis le mobile', () => {
  it('conserve une même page de texte et transmet le choix français ou anglais', () => {
    for (const texte of ['conditions', 'confidentialite', 'mentions-legales', 'cookies'] as TexteJuridique[]) {
      for (const langue of ['fr', 'en'] as const) {
        const url = new URL(adresseTexteJuridique('https://prestakonnect.com', texte, langue));
        expect(url.pathname).toBe(`/${texte}`);
        expect(langueTexteJuridique(url.pathname, url.searchParams.get('langue'))).toBe(langue);
      }
    }
  });
  it('ignore les langues non admises et ne change pas celle des autres parcours', () => {
    for (const langue of [null, '', 'FR', 'es', 'fr,en']) expect(langueTexteJuridique('/conditions', langue)).toBeNull();
    for (const chemin of ['/', '/connexion', '/admin', '/en/services', '/conditions/autre']) {
      expect(langueTexteJuridique(chemin, 'en')).toBeNull();
    }
  });
});

describe('version précédente des textes (06/11/2026)', () => {
  it('a sa propre adresse, et la langue choisie s’y applique aussi', () => {
    for (const texte of ['conditions', 'confidentialite', 'mentions-legales'] as TexteJuridique[]) {
      const url = new URL(adresseTexteJuridique('https://prestakonnect.com', texte, 'en', VERSION_PRECEDENTE));
      expect(url.pathname).toBe(`/${texte}/${VERSION_PRECEDENTE}`);
      expect(langueTexteJuridique(url.pathname, 'en')).toBe('en');
    }
  });
  it('le détail des cookies n’a pas de version précédente', () => {
    expect(new URL(adresseTexteJuridique('https://prestakonnect.com', 'cookies', 'fr', VERSION_PRECEDENTE)).pathname).toBe('/cookies');
    expect(langueTexteJuridique('/cookies/0.4', 'fr')).toBeNull();
  });
});
