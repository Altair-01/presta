import { duree, heure, libelleCatalogue, libelleModele, localeDe, montant, traduire, type Langue, type Variables } from '@presta/i18n/src/noyau';
import type { Mecanique, Prestation, FormeTemps, ReglePrix } from '@presta/types';

/** Tout ce qu'il faut pour écrire dans une langue : textes, montants, dates. */
export type Outils = {
  langue: Langue;
  locale: string;
  t: (texte: string, variables?: Variables) => string;
  fcfa: (valeur: number) => string;
  catalogue: (label: string | null | undefined) => string;
  /** Texte d'un modèle de métier : question, aide, choix, option, unité. */
  modele: (texte: string | null | undefined) => string;
  /** « 14h00 » ou « 14:00 », en minutes depuis minuit. */
  heure: (minutes: number) => string;
  duree: (minutes: number) => string;
  dateCourte: (jour: string) => string;
  dateHeure: (instant: string) => string;
};

export function outils(langue: Langue): Outils {
  const locale = localeDe(langue);
  return {
    langue,
    locale,
    t: (texte, variables) => traduire(langue, texte, variables),
    fcfa: (v) => montant(langue, v),
    catalogue: (label) => libelleCatalogue(langue, label),
    modele: (texte) => libelleModele(langue, texte),
    heure: (minutes) => heure(langue, minutes),
    duree: (minutes) => duree(langue, minutes),
    dateCourte: (jour) =>
      new Date(`${jour.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }),
    dateHeure: (instant) =>
      new Date(instant).toLocaleString(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
  };
}

/** Prix d'une prestation, selon sa règle. Même logique que l'application. */
export function prixAffiche(
  o: Outils,
  p: Pick<Prestation, 'regle_prix' | 'prix_fcfa' | 'prix_max_fcfa' | 'unite'>,
): string {
  const { t, fcfa } = o;
  switch (p.regle_prix) {
    case 'fixe':
      return p.prix_fcfa !== null ? fcfa(p.prix_fcfa) : t('Prix à préciser');
    case 'unite':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / ${p.unite ? o.modele(p.unite) : t('unité')}` : t('Prix à préciser');
    case 'heure':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / h` : t('Prix à préciser');
    case 'fourchette':
      return p.prix_fcfa !== null && p.prix_max_fcfa !== null
        ? t('{min} à {max}', { min: fcfa(p.prix_fcfa), max: fcfa(p.prix_max_fcfa) })
        : t('Prix à préciser');
    case 'devis':
      return p.prix_fcfa !== null ? t('Sur devis · dès {prix}', { prix: fcfa(p.prix_fcfa) }) : t('Sur devis');
  }
}

export function dureeAffichee(o: Outils, minutes: number | null): string | null {
  return minutes ? o.duree(minutes) : null;
}

export function actionDe(o: Outils, mecanique: Mecanique): string {
  return {
    instantanee: o.t('Réserver'),
    demande: o.t('Demander une date'),
    devis: o.t('Demander un devis'),
  }[mecanique];
}

/** Libellé du bouton principal d'une fiche, selon ses prestations. */
export function actionPrincipale(o: Outils, prestations: Pick<Prestation, 'mecanique'>[]): string {
  if (prestations.length === 0) return o.t('Demander une réservation');
  const mecaniques = new Set(prestations.map((p) => p.mecanique));
  if (mecaniques.size === 1) return actionDe(o, [...mecaniques][0]);
  if (mecaniques.has('instantanee')) return o.t('Réserver');
  return o.t('Demander une réservation');
}

export function libelleForme(o: Outils, forme: FormeTemps): string {
  return {
    creneau: o.t('Rendez-vous'),
    journee: o.t('À la journée'),
    recurrence: o.t('Régulier'),
    urgence: o.t('Urgence'),
    delai: o.t('À livrer'),
  }[forme];
}

export function libelleRegle(o: Outils, regle: ReglePrix): string {
  return {
    fixe: o.t('Prix fixe'),
    unite: o.t("À l'unité"),
    heure: o.t("À l'heure"),
    fourchette: o.t('Fourchette'),
    devis: o.t('Sur devis'),
  }[regle];
}

export function initiales(nom: string | null | undefined): string {
  const mots = (nom ?? '').trim().split(/\s+/).filter(Boolean);
  return (mots.slice(0, 2).map((m) => m[0]).join('') || '?').toUpperCase();
}
