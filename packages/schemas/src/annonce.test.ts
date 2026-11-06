import { describe, expect, it } from 'vitest';
import { ajouterNote, assezVisible, noteDefinitive, notesDuCompte, texteAnnonce, type AnnonceAffichee } from './annonce';

const annonce: AnnonceAffichee = {
  version: '0.5',
  titre_fr: 'Nos conditions évoluent',
  titre_en: 'Our terms are changing',
  corps_fr: 'Texte',
  corps_en: 'Text',
  date_effet: null,
};
const A = 'compte-a';
const B = 'compte-b';

describe('annonce des textes', () => {
  it('suit la langue, le français par défaut', () => {
    expect(texteAnnonce(annonce, 'en').titre).toBe('Our terms are changing');
    expect(texteAnnonce(annonce, 'fr').corps).toBe('Texte');
    expect(texteAnnonce(annonce, 'wo').titre).toBe('Nos conditions évoluent');
  });

  it('garde une note par compte et événement, et la fermeture couvre la présentation', () => {
    let file = ajouterNote([], { profil: A, version: '0.5', evenement: 'presentee' });
    file = ajouterNote(file, { profil: A, version: '0.5', evenement: 'presentee' });
    expect(file).toEqual([{ profil: A, version: '0.5', evenement: 'presentee' }]);
    file = ajouterNote(file, { profil: A, version: '0.5', evenement: 'fermee' });
    expect(file).toEqual([{ profil: A, version: '0.5', evenement: 'fermee' }]);
    file = ajouterNote(file, { profil: A, version: '0.5', evenement: 'presentee' });
    expect(file).toEqual([{ profil: A, version: '0.5', evenement: 'fermee' }]);
    // Un autre compte a ses propres notes : la fermeture de A ne couvre pas B.
    file = ajouterNote(file, { profil: B, version: '0.5', evenement: 'presentee' });
    expect(file).toHaveLength(2);
  });

  it('ne garde que les notes du compte courant, aucune après déconnexion', () => {
    const file = [
      { profil: A, version: '0.5', evenement: 'fermee' as const },
      { profil: B, version: '0.5', evenement: 'presentee' as const },
    ];
    expect(notesDuCompte(file, B)).toEqual([file[1]]);
    expect(notesDuCompte(file, null)).toEqual([]);
  });

  it("n'a aucun événement d'acceptation", () => {
    // @ts-expect-error : « acceptee » n'existe pas.
    ajouterNote([], { profil: A, version: '0.5', evenement: 'acceptee' });
  });

  it('distingue les erreurs définitives des pannes', () => {
    expect(noteDefinitive({ hint: 'annonce_inconnue' })).toBe(true);
    expect(noteDefinitive({ hint: 'annonce_autre_compte' })).toBe(true);
    expect(noteDefinitive({ hint: null, code: 'PGRST301' })).toBe(false);
    expect(noteDefinitive(null)).toBe(false);
  });

  it('présentée seulement si au moins la moitié est à l’écran', () => {
    expect(assezVisible(100, 200, 800)).toBe(true);
    expect(assezVisible(700, 200, 800)).toBe(true); // la moitié tout juste
    expect(assezVisible(701, 200, 800)).toBe(false);
    expect(assezVisible(-150, 200, 800)).toBe(false);
    expect(assezVisible(-100, 200, 800)).toBe(true);
    expect(assezVisible(900, 200, 800)).toBe(false);
    expect(assezVisible(0, 0, 800)).toBe(false);
  });
});
