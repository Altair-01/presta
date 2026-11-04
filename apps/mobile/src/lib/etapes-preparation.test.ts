import { describe, expect, it } from 'vitest';
import { etapesPreparation, prochaineEtape, type DonneesPreparation } from './etapes-preparation';

const l = {
  aCreer: 'À créer', creee: 'Créée', ficheDabord: 'Fiche d’abord',
  aucunePrestation: 'Aucune active', prestationsActives: (n: number) => `${n} active(s)`, ajouterPrestation: 'Ajoutez',
  horairesPublies: 'Publiés', horairesAbsents: 'Non publiés', aConfirmer: 'À confirmer',
  verifiee: 'Vérifiée', dossier: { brouillon: 'À compléter', soumise: 'En cours', validee: 'Validée', refusee: 'À corriger' },
  invisible: 'Invisible', enLecture: 'Chargement…', illisible: 'Lecture impossible',
};
const etats = (d: DonneesPreparation) => etapesPreparation(d, l).map((e) => [e.cle, e.etat]);
const base: DonneesPreparation = { fiche: { verifie: false }, statutDossier: null, prestationsActives: 0, horairesPublies: false };

describe('préparation du prestataire', () => {
  it('sans fiche : tout le reste attend la fiche', () => {
    const e = etapesPreparation({ ...base, fiche: null }, l);
    expect(e.map((x) => x.etat)).toEqual(['a_faire', 'bloque', 'bloque', 'bloque']);
    expect(prochaineEtape(e)?.cle).toBe('fiche');
  });

  it('fiche créée : prestations à ajouter d’abord, horaires conseillés, dossier à compléter', () => {
    expect(etats(base)).toEqual([['fiche', 'fait'], ['prestations', 'a_faire'], ['disponibilites', 'conseille'], ['verification', 'a_faire']]);
    expect(prochaineEtape(etapesPreparation(base, l))?.cle).toBe('prestations');
  });

  it('le badge fait foi, même sans dossier en base (fiche validée par l’équipe)', () => {
    const e = etapesPreparation({ ...base, fiche: { verifie: true }, statutDossier: null, prestationsActives: 2, horairesPublies: true }, l);
    expect(e.every((x) => x.etat === 'fait')).toBe(true);
    expect(e[1].valeur).toBe('2 active(s)');
    expect(prochaineEtape(e)).toBeNull();
  });

  it('dossier soumis : en cours, rien à proposer de ce côté', () => {
    const e = etapesPreparation({ ...base, statutDossier: 'soumise', prestationsActives: 1, horairesPublies: true }, l);
    expect(e[3]).toMatchObject({ etat: 'en_cours', valeur: 'En cours' });
    expect(prochaineEtape(e)).toBeNull();
  });

  it('dossier à corriger, ou validé mais badge retombé : de nouveau à faire', () => {
    expect(etapesPreparation({ ...base, statutDossier: 'refusee' }, l)[3]).toMatchObject({ etat: 'a_faire', valeur: 'À corriger' });
    expect(etapesPreparation({ ...base, statutDossier: 'validee' }, l)[3]).toMatchObject({ etat: 'a_faire', valeur: 'À compléter' });
  });

  it('nombres pas encore lus : inconnus, jamais faits ni proposés', () => {
    const e = etapesPreparation({ ...base, prestationsActives: undefined, horairesPublies: undefined }, l);
    expect(e.slice(1, 3).map((x) => [x.etat, x.valeur])).toEqual([['inconnu', 'Chargement…'], ['inconnu', 'Chargement…']]);
    expect(prochaineEtape(e)).toBeNull();
  });

  it('lecture ratée : « Lecture impossible », et aucune étape suivante tirée de ce qui n’a pas été lu', () => {
    const e = etapesPreparation({ ...base, prestationsActives: undefined, horairesPublies: true, echec: true }, l);
    expect(e[1]).toMatchObject({ etat: 'inconnu', valeur: 'Lecture impossible' });
    expect(prochaineEtape(e)).toBeNull();
    // Ce qui précède l'inconnu reste proposé ; une étape seulement conseillée attend que tout soit lu.
    expect(prochaineEtape(etapesPreparation({ ...base, statutDossier: undefined, prestationsActives: 0, horairesPublies: true }, l))?.cle).toBe('prestations');
    expect(prochaineEtape(etapesPreparation({ ...base, fiche: { verifie: true }, statutDossier: undefined, prestationsActives: 1, horairesPublies: undefined }, l))).toBeNull();
  });

  it('dossier pas encore lu (hors ligne) : jamais pris pour un brouillon, le badge fait toujours foi', () => {
    const e = etapesPreparation({ ...base, statutDossier: undefined, prestationsActives: 1, horairesPublies: true }, l);
    expect(e[3]).toMatchObject({ etat: 'inconnu', valeur: 'Chargement…' });
    expect(prochaineEtape(e)).toBeNull();
    expect(etapesPreparation({ ...base, fiche: { verifie: true }, statutDossier: undefined }, l)[3]).toMatchObject({ etat: 'fait' });
  });

  it('seuls les horaires manquent : ils sont proposés, sans être présentés comme obligatoires', () => {
    const e = etapesPreparation({ ...base, fiche: { verifie: true }, prestationsActives: 1, horairesPublies: false }, l);
    expect(prochaineEtape(e)).toMatchObject({ cle: 'disponibilites', etat: 'conseille', detail: 'À confirmer' });
  });
});
