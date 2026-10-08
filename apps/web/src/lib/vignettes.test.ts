import { describe, expect, it } from 'vitest';
import { cheminVignette, vignette } from './vignettes';

const BASE = 'https://projet.supabase.co/storage/v1/object/public/fiches/';

describe('vignettes des photos de fiche (ANO-035)', () => {
  it('même nom, dossier « vignettes »', () => {
    expect(vignette(`${BASE}uid-1/photo.jpg`)).toBe(`${BASE}uid-1/vignettes/photo.jpg`);
    expect(cheminVignette('uid-1/photo.jpg')).toBe('uid-1/vignettes/photo.jpg');
  });
  it('une adresse qui n’est pas une photo de fiche reste telle quelle', () => {
    expect(vignette('https://exemple.sn/photo.jpg')).toBe('https://exemple.sn/photo.jpg');
    expect(vignette(`${BASE}uid-1/vignettes/photo.jpg`)).toBe(`${BASE}uid-1/vignettes/photo.jpg`);
    expect(cheminVignette('photo.jpg')).toBeNull();
  });
});
