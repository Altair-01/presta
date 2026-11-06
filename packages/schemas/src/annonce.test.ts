import { describe, expect, it } from 'vitest';
import { ajouterNote, assezVisible, avecDateConfirmee, echeanceAnnonce, noteDefinitive, notesDuCompte, texteAnnonce, viderFile, type AnnonceAffichee, type NoteAnnonce, type ResultatNote } from './annonce';

const annonce: AnnonceAffichee = {
  version: '0.5',
  titre_fr: 'Nos conditions évoluent',
  titre_en: 'Our terms are changing',
  corps_fr: 'Texte',
  corps_en: 'Text',
  date_effet: null,
  delai_jours: null,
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

describe('viderFile (revue Codex R33-1)', () => {
  const note = (profil: string, evenement: 'presentee' | 'fermee'): NoteAnnonce => ({ profil, version: '0.5', evenement });
  function banc(compte: string | null, reponses: ResultatNote[]) {
    const etat = { file: [] as NoteAnnonce[], compte, envoyees: [] as string[] };
    const noter = async (n: NoteAnnonce) => {
      etat.envoyees.push(`${n.profil}:${n.evenement}`);
      return reponses.shift() ?? 'ok';
    };
    const vider = () => viderFile({ lire: () => etat.file, ecrire: (f) => void (etat.file = f), compte: () => etat.compte, noter });
    return { etat, vider };
  }

  it('relit la file à chaque tour : une note ajoutée pendant un envoi part à la suite', async () => {
    const { etat, vider } = banc(A, []);
    etat.file = [note(A, 'presentee')];
    const fin = vider();
    etat.file = ajouterNote(etat.file, note(A, 'fermee'));
    await fin;
    expect(etat.envoyees).toEqual([`${A}:presentee`, `${A}:fermee`]);
    expect(etat.file).toEqual([]);
  });

  it('erreur réseau sur le compte courant : arrêt, la note reste en attente', async () => {
    const { etat, vider } = banc(A, ['reessayer']);
    etat.file = [note(A, 'fermee')];
    await vider();
    expect(etat.envoyees).toEqual([`${A}:fermee`]);
    expect(etat.file).toEqual([note(A, 'fermee')]);
  });

  it('compte changé pendant un envoi en échec : la note est abandonnée, celle du nouveau compte part', async () => {
    const { etat, vider } = banc(A, ['reessayer']);
    etat.file = [note(A, 'presentee')];
    const fin = vider();
    etat.compte = B;
    etat.file = [...etat.file, note(B, 'presentee')];
    await fin;
    expect(etat.envoyees).toEqual([`${A}:presentee`, `${B}:presentee`]);
    expect(etat.file).toEqual([]);
  });

  it('note définitive : retirée, la suite continue (pas de boucle sans fin)', async () => {
    const { etat, vider } = banc(A, ['definitive', 'definitive']);
    etat.file = [note(A, 'presentee'), { ...note(A, 'fermee'), version: '0.6' }];
    await vider();
    expect(etat.envoyees).toHaveLength(2);
    expect(etat.file).toEqual([]);
  });

  it('sans compte : rien ne part', async () => {
    const { etat, vider } = banc(null, []);
    etat.file = [note(A, 'presentee')];
    await vider();
    expect(etat.envoyees).toEqual([]);
    expect(etat.file).toEqual([]);
  });
});

describe('échéance annoncée', () => {
  it('date du serveur : la date ; délai sans date : le délai ; ni l’un ni l’autre : inconnue', () => {
    expect(echeanceAnnonce({ ...annonce, date_effet: '2026-11-30' })).toEqual({ genre: 'date', date: '2026-11-30' });
    expect(echeanceAnnonce({ ...annonce, delai_jours: 15 })).toEqual({ genre: 'delai', jours: 15 });
    expect(echeanceAnnonce({ ...annonce, delai_jours: 0 })).toEqual({ genre: 'delai', jours: 0 });
    expect(echeanceAnnonce(annonce)).toEqual({ genre: 'inconnue' });
  });

  it('la date confirmée par la note l’emporte ; une réponse sans date ne retire rien', () => {
    const relatif = { ...annonce, delai_jours: 15 };
    expect(echeanceAnnonce(avecDateConfirmee(relatif, '2026-11-22'))).toEqual({ genre: 'date', date: '2026-11-22' });
    expect(avecDateConfirmee(relatif, null)).toBe(relatif);
  });
});
