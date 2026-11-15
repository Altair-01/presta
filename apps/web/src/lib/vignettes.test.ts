import { describe, expect, it } from 'vitest';
import { cheminVignette, cheminVignetteWebp, cheminsVignettes, vignette } from './vignettes';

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
  it('une photo marquée « -w » a une vignette WebP, que les cartes demandent', () => {
    expect(vignette(`${BASE}uid-1/17-abc-w.jpg`)).toBe(`${BASE}uid-1/vignettes/17-abc-w.webp`);
    expect(cheminVignetteWebp('uid-1/17-abc-w.jpg')).toBe('uid-1/vignettes/17-abc-w.webp');
    expect(cheminsVignettes('uid-1/17-abc-w.jpg')).toEqual(['uid-1/vignettes/17-abc-w.jpg', 'uid-1/vignettes/17-abc-w.webp']);
  });
  it('sans la marque, la vignette JPEG seule (photos d’avant, de l’application, de Safari)', () => {
    expect(cheminVignetteWebp('uid-1/photo.jpg')).toBeNull();
    expect(cheminVignetteWebp('uid-1/photo-w.png')).toBeNull();
    expect(cheminVignetteWebp('uid-1/vignettes/photo-w.jpg')).toBeNull();
    expect(cheminsVignettes('uid-1/photo.jpg')).toEqual(['uid-1/vignettes/photo.jpg']);
  });
});
