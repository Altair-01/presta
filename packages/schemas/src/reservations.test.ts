import { describe, expect, it } from 'vitest';
import { demandeDepassee, etatAffiche, jourChoisissable, joursDeLivraison, refusCreneau } from './reservations';

describe('etatAffiche', () => {
  it('« libre » sans horaires publiés devient « à confirmer »', () => {
    expect(etatAffiche({ etat: 'libre', horaires_publies: false })).toBe('a_confirmer');
    expect(etatAffiche({ etat: 'libre', horaires_publies: true })).toBe('libre');
  });
  it('garde l’état du serveur quand il ne dit rien des horaires (serveur d’avant)', () => {
    expect(etatAffiche({ etat: 'libre' })).toBe('libre');
  });
  it('complet, fermé et passé ne changent pas ; sans date, rien', () => {
    expect(etatAffiche({ etat: 'pris', horaires_publies: false })).toBe('pris');
    expect(etatAffiche({ etat: 'ferme', horaires_publies: false })).toBe('ferme');
    expect(etatAffiche({ etat: 'passe' })).toBe('passe');
    expect(etatAffiche({ etat: null })).toBeNull();
  });
  it('un jour à confirmer reste choisissable', () => {
    expect(jourChoisissable('a_confirmer')).toBe(true);
    expect(jourChoisissable('pris')).toBe(false);
  });
});

describe('demandeDepassee', () => {
  const midi = new Date('2026-10-27T12:00:00Z');
  const demande = { statut: 'en_attente', type_creneau: 'journee', heure_debut: null, date_evenement: '2026-10-26' };
  it('date passée : dépassée', () => expect(demandeDepassee(demande, midi)).toBe(true));
  it('journée d’aujourd’hui : encore confirmable', () =>
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-27' }, midi)).toBe(false));
  it('horaire d’aujourd’hui : dépassée dès l’heure de début (heure de Dakar = UTC)', () => {
    const horaire = { ...demande, date_evenement: '2026-10-27', type_creneau: 'horaire' };
    expect(demandeDepassee({ ...horaire, heure_debut: '11:30:00' }, midi)).toBe(true);
    expect(demandeDepassee({ ...horaire, heure_debut: '12:00:00' }, midi)).toBe(true);
    expect(demandeDepassee({ ...horaire, heure_debut: '14:00:00' }, midi)).toBe(false);
  });
  it('jamais une demande close', () => expect(demandeDepassee({ ...demande, statut: 'confirmee' }, midi)).toBe(false));
  it('hors calendrier (livraison, urgence) : dépassée seulement le lendemain de son dernier jour (PK-15)', () => {
    const livraison = { ...demande, hors_calendrier: true };
    expect(demandeDepassee({ ...livraison, date_evenement: '2026-10-26' }, midi)).toBe(true);
    expect(demandeDepassee({ ...livraison, date_evenement: '2026-10-27' }, midi)).toBe(false);
    expect(demandeDepassee({ ...livraison, date_evenement: '2026-10-25', date_fin: '2026-10-27' }, midi)).toBe(false);
    expect(demandeDepassee({ ...livraison, date_evenement: '2026-10-24', date_fin: '2026-10-26' }, midi)).toBe(true);
  });
  it('bornes : minuit, 23 h 59, minute exacte du début (Dakar = UTC)', () => {
    const minuit = new Date('2026-10-27T00:00:00Z');
    const veille2359 = new Date('2026-10-26T23:59:00Z');
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-27' }, minuit)).toBe(false);
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-26' }, minuit)).toBe(true);
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-26' }, veille2359)).toBe(false);
    const horaire = { ...demande, date_evenement: '2026-10-27', type_creneau: 'horaire' };
    expect(demandeDepassee({ ...horaire, heure_debut: '00:00:00' }, minuit)).toBe(true);
    expect(demandeDepassee({ ...horaire, heure_debut: '00:01:00' }, minuit)).toBe(false);
    expect(demandeDepassee({ ...demande, hors_calendrier: true, date_evenement: '2026-10-26' }, veille2359)).toBe(false);
  });
  it('indépendant du fuseau de l’appareil : la même instant donne le même résultat', () => {
    // `Date` porte un instant UTC ; la règle ne lit que des composantes UTC.
    const instant = new Date(Date.UTC(2026, 9, 27, 23, 30));
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-27', type_creneau: 'horaire', heure_debut: '23:00:00' }, instant)).toBe(true);
    expect(demandeDepassee({ ...demande, date_evenement: '2026-10-28' }, instant)).toBe(false);
  });
});

describe('refusCreneau', () => {
  it('lit le motif du serveur, « pris » par défaut', () => {
    expect(refusCreneau('date_passee')).toBe('date_passee');
    expect(refusCreneau('ferme')).toBe('ferme');
    expect(refusCreneau(undefined)).toBe('pris');
    expect(refusCreneau('autre')).toBe('pris');
  });
});

import { auteurEvenement, empreinteCourte, estTacite, libelleEvenement } from './historique';

describe('historique', () => {
  it('nomme chaque étape, et reste lisible pour un type inconnu', () => {
    expect(libelleEvenement('devis_envoye')).toBe('Devis envoyé');
    expect(libelleEvenement('report_inconnu')).toBe('Étape enregistrée');
  });
  it('dit qui a agi, sans identité', () => {
    expect(auteurEvenement('systeme')).toBe('automatiquement');
    expect(auteurEvenement(null)).toBeNull();
  });
  it('repère une confirmation tacite et abrège l’empreinte', () => {
    expect(estTacite({ type: 'prestation_validee', methode: 'tacite' })).toBe(true);
    expect(empreinteCourte('3f9a01c2ffff')).toBe('3f9a 01c2');
  });
});

import { heureSaisie, messageReport, reportPossible } from './reports';

describe('reports', () => {
  const r = { statut: 'confirmee', date_evenement: '2026-10-30', heure_debut: null, etat_prestation: 'a_venir' };
  const midi = new Date('2026-10-27T12:00:00Z');
  it('se propose avant le début, pas après ni sur une urgence', () => {
    expect(reportPossible(r, midi)).toBe(true);
    expect(reportPossible({ ...r, date_evenement: '2026-10-27', heure_debut: '11:00:00' }, midi)).toBe(false);
    expect(reportPossible({ ...r, urgence: true }, midi)).toBe(false);
    expect(reportPossible({ ...r, etat_prestation: 'declaree_terminee' }, midi)).toBe(false);
  });
  it('lit une heure saisie', () => {
    expect(heureSaisie('9h05')).toBe('09:05:00');
    expect(heureSaisie('14:30')).toBe('14:30:00');
    expect(heureSaisie('25:00')).toBeNull();
  });
  it('traduit les refus du serveur', () => {
    expect(messageReport('reports_epuises')).toContain('atteint');
    expect(messageReport('inconnu')).toContain('Vérifiez');
  });
});

import { reprise } from './reprise';

describe('reprise', () => {
  const p = {
    id: 'p1',
    champs: [{ cle: 'type', type: 'texte' }, { cle: 'lieu', type: 'lieu' }],
    regle_prix: 'unite',
    forme: 'journee',
    prestation_options: [{ id: 'o1', actif: true, quantite_max: 2 }, { id: 'o2', actif: false, quantite_max: 5 }],
  };
  it('reprend les réponses et options encore valables, jamais le lieu', () => {
    const r = reprise({ prestation_id: 'p1', reponses: { type: 'Mariage', lieu: 'Rue X', ancienne: 'oui' }, options_choisies: [{ id: 'o1', quantite: 9 }, { id: 'o2', quantite: 1 }], quantite: 3 }, p);
    expect(r).toEqual({ reponses: { type: 'Mariage' }, options: { o1: 2 }, quantite: '3' });
  });
  it('rien pour une autre prestation', () => {
    expect(reprise({ prestation_id: 'autre', reponses: {}, options_choisies: [], quantite: null }, p)).toBeNull();
  });
  it('quantité générale : seulement si la règle actuelle la demande, et dans les bornes (PK-21)', () => {
    const ancienne = { prestation_id: 'p1', reponses: {}, options_choisies: [], quantite: 3 };
    expect(reprise(ancienne, { ...p, regle_prix: 'fixe' })?.quantite).toBe('');
    expect(reprise(ancienne, { ...p, regle_prix: 'heure', forme: 'creneau' })?.quantite).toBe('');
    expect(reprise(ancienne, { ...p, regle_prix: 'heure', forme: 'journee' })?.quantite).toBe('3');
    expect(reprise({ ...ancienne, quantite: 20000 }, p)?.quantite).toBe('');
    expect(reprise({ ...ancienne, quantite: 0 }, p)?.quantite).toBe('');
  });
});

import { bornesPeriode } from './statistiques';

describe('bornesPeriode', () => {
  const m = new Date('2026-10-28T10:00:00Z');
  it('30 jours, 3 mois, 12 mois jusqu’à aujourd’hui', () => {
    expect(bornesPeriode('30j', m)).toEqual({ depuis: '2026-09-29', jusqua: '2026-10-28' });
    expect(bornesPeriode('3m', m)).toEqual({ depuis: '2026-07-28', jusqua: '2026-10-28' });
    expect(bornesPeriode('12m', m)).toEqual({ depuis: '2025-10-28', jusqua: '2026-10-28' });
  });
});

import { teteDeSerie } from './reservations';

describe('teteDeSerie', () => {
  const s = (rang: number, statut: string) => ({ serie_id: 's1', serie_rang: rang, statut });
  it('la première date, puis la suivante quand elle a expiré', () => {
    expect(teteDeSerie(s(2, 'en_attente'), [s(1, 'en_attente'), s(2, 'en_attente')])).toBe(false);
    expect(teteDeSerie(s(2, 'en_attente'), [s(1, 'expiree'), s(2, 'en_attente')])).toBe(true);
    expect(teteDeSerie({ statut: 'en_attente' }, [])).toBe(true);
  });
  it('la valeur du serveur fait foi : la 1re date peut manquer à la page chargée (PK-18)', () => {
    // Page qui ne contient que la 2e date : sans le serveur, elle passerait pour la tête.
    expect(teteDeSerie({ ...s(2, 'en_attente'), tete_de_serie: false }, [s(2, 'en_attente')])).toBe(false);
    expect(teteDeSerie({ ...s(2, 'en_attente'), tete_de_serie: true }, [s(1, 'en_attente'), s(2, 'en_attente')])).toBe(true);
    expect(teteDeSerie({ ...s(2, 'en_attente'), tete_de_serie: null }, [s(2, 'en_attente')])).toBe(true);
  });
});

describe('joursDeLivraison', () => {
  it('un jour complet se choisit pour une livraison ; fermé et passé, non (07/11/2026)', () => {
    const j = joursDeLivraison({
      lundi: { etat: 'pris', horaires_publies: true },
      mardi: { etat: 'pris', horaires_publies: false },
      dimanche: { etat: 'ferme', horaires_publies: true },
      hier: { etat: 'passe', horaires_publies: true },
    });
    expect(etatAffiche(j.lundi)).toBe('libre');
    expect(etatAffiche(j.mardi)).toBe('a_confirmer');
    expect(jourChoisissable(etatAffiche(j.dimanche))).toBe(false);
    expect(jourChoisissable(etatAffiche(j.hier))).toBe(false);
  });
});
