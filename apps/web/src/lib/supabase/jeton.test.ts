import { describe, expect, it } from 'vitest';
import { heureAuthentification } from './jeton';

const jeton = (charge: object) =>
  `e30.${Buffer.from(JSON.stringify(charge)).toString('base64url')}.signature`;

describe('heureAuthentification', () => {
  it('prend la première authentification (mot de passe avant second facteur)', () => {
    expect(heureAuthentification(jeton({ amr: [{ method: 'totp', timestamp: 2000 }, { method: 'password', timestamp: 1000 }] }))).toBe(1000);
  });
  it('rend null sans amr, sans jeton ou avec un jeton illisible', () => {
    expect(heureAuthentification(jeton({ sub: 'x' }))).toBeNull();
    expect(heureAuthentification(undefined)).toBeNull();
    expect(heureAuthentification('pas-un-jeton')).toBeNull();
  });
});
