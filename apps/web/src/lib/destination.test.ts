import { describe, expect, it } from 'vitest';
import { destinationSure } from './destination';

describe('adresse de retour : un chemin de ce site, jamais une autre origine', () => {
  it('garde le chemin, les paramètres et l’ancre', () => {
    expect(destinationSure('/reservations?onglet=passees#haut')).toBe('/reservations?onglet=passees#haut');
  });
  it('refuse toute autre origine (redirection ouverte)', () => {
    for (const piege of ['//ailleurs.com', '/\\ailleurs.com', 'https://ailleurs.com', 'javascript:alert(1)', 'ailleurs'])
      expect(destinationSure(piege)).toBe('/');
  });
  it('sans adresse, l’accueil ou le repli demandé', () => {
    expect(destinationSure(null)).toBe('/');
    expect(destinationSure('', '/compte')).toBe('/compte');
  });
});
