import { describe, expect, it } from 'vitest';
import { adresseTexteJuridique, langueTexteJuridique, type TexteJuridique } from './juridique';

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
