import { describe, expect, it } from 'vitest';
import { dateLue } from './dateLue';

const nov = new Date('2026-11-05T10:00:00');

describe('dateLue', () => {
  it('écrit la date dans la langue de la page, sans année quand c’est celle-ci', () => {
    expect(dateLue('2026-11-14', 'fr-FR', nov)).toBe('samedi 14 novembre');
    expect(dateLue('2026-11-14', 'en-GB', nov)).toBe('Saturday 14 November');
  });
  it('ajoute l’année quand elle change, jour et mois abrégés pour tenir sur une ligne', () => {
    expect(dateLue('2027-01-02', 'fr-FR', nov)).toBe('sam. 2 janv. 2027');
    expect(dateLue('2027-09-29', 'en-GB', nov)).toBe('Wed, 29 Sept 2027');
  });
  it('ne décale jamais le jour, quel que soit le fuseau', () => {
    expect(dateLue('2026-12-31', 'fr-FR', nov)).toBe('jeudi 31 décembre');
  });
});
