import { describe, expect, it } from 'vitest';
import { codeSms, completionProfil, numeroInternational, profilPersonnel } from './index';

describe('profil', () => {
  it('profil personnel : bornes de la base, champs vides rendus nuls', () => {
    const base = { prenom: ' Awa ', nom: 'Diop', nom_affichage: '', bio: '', ville: 'Dakar', region: '' };
    const r = profilPersonnel.parse(base);
    expect(r).toEqual({ prenom: 'Awa', nom: 'Diop', nom_affichage: null, bio: null, ville: 'Dakar', region: null });
    expect(profilPersonnel.safeParse({ ...base, prenom: '' }).success).toBe(false);
    expect(profilPersonnel.safeParse({ ...base, bio: 'x'.repeat(501) }).success).toBe(false);
    expect(profilPersonnel.safeParse({ ...base, nom_affichage: 'A' }).success).toBe(false);
  });

  it('numéro international : indicatif choisi, 0 national retiré, règles sénégalaises', () => {
    expect(numeroInternational('+221', '77 123 45 67')).toBe('+221771234567');
    expect(numeroInternational('+221', '33 821 00 00')).toBeNull();
    expect(numeroInternational('+33', '06 12 34 56 78')).toBe('+33612345678');
    expect(numeroInternational('+221', '+33612345678')).toBe('+33612345678');
    expect(numeroInternational('+1', '12')).toBeNull();
  });

  it('code SMS : six chiffres', () => {
    expect(codeSms.safeParse('123456').success).toBe(true);
    expect(codeSms.safeParse('12345').success).toBe(false);
    expect(codeSms.safeParse('12a456').success).toBe(false);
  });

  it('complétion : ce qui manque, la fiche en plus pour un prestataire', () => {
    expect(completionProfil({ prenom: 'Awa', nom: 'Diop', telephone_verifie: false })).toEqual({
      pourcentage: 17,
      manque: ['Photo de profil', 'Bannière', 'Présentation', 'Ville', 'Téléphone vérifié'],
    });
    // Sans changement de numéro proposé, le téléphone ne compte pas.
    expect(completionProfil({ prenom: 'Awa', nom: 'Diop' })).toEqual({
      pourcentage: 20,
      manque: ['Photo de profil', 'Bannière', 'Présentation', 'Ville'],
    });
    const plein = { prenom: 'A', nom: 'B', avatar_url: 'x', banniere_url: 'y', bio: 'z', ville: 'v', telephone_verifie: true };
    expect(completionProfil(plein).pourcentage).toBe(100);
    expect(completionProfil({ ...plein, prestataire: { fiche: true, verifiee: false } }).manque).toEqual(['Vérification de la fiche']);
  });
});
