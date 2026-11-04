import type { Verification } from '@presta/types';
import type { NomIcone } from '../components/Icone';

/**
 * Préparation de l'activité d'un prestataire : quatre étapes lues dans ses
 * vraies données, jamais supposées. Seule la vérification par l'équipe rend la
 * fiche visible des clients ; les horaires sont conseillés (sans eux, les jours
 * s'affichent « À confirmer »).
 */
export type CleEtape = 'fiche' | 'prestations' | 'disponibilites' | 'verification';
/** `fait`, `a_faire`, `en_cours` (chez l'équipe), `conseille` (facultatif), `bloque` (fiche d'abord). */
export type EtatEtape = 'fait' | 'a_faire' | 'en_cours' | 'conseille' | 'bloque';
export type Etape = { cle: CleEtape; etat: EtatEtape; valeur: string; detail?: string };

export type DonneesPreparation = {
  fiche: { verifie: boolean } | null;
  /** undefined : pas encore lu (ou lecture en échec) ; null : aucun dossier. */
  statutDossier: Verification['statut'] | null | undefined;
  /** null : pas encore lu (ou lecture en échec). */
  prestationsActives: number | null;
  horairesPublies: boolean | null;
};

type Libelles = {
  aCreer: string; creee: string; ficheDabord: string;
  aucunePrestation: string; prestationsActives: (n: number) => string; ajouterPrestation: string;
  horairesPublies: string; horairesAbsents: string; aConfirmer: string;
  verifiee: string; dossier: Record<Verification['statut'], string>; invisible: string;
  enLecture: string;
};

export function etapesPreparation(d: DonneesPreparation, l: Libelles): Etape[] {
  if (!d.fiche) {
    return [
      { cle: 'fiche', etat: 'a_faire', valeur: l.aCreer },
      { cle: 'prestations', etat: 'bloque', valeur: '', detail: l.ficheDabord },
      { cle: 'disponibilites', etat: 'bloque', valeur: '', detail: l.ficheDabord },
      { cle: 'verification', etat: 'bloque', valeur: '', detail: l.ficheDabord },
    ];
  }
  const statut = d.statutDossier ?? 'brouillon';
  const verification: Etape = d.fiche.verifie
    ? { cle: 'verification', etat: 'fait', valeur: l.verifiee }
    : d.statutDossier === undefined
      ? { cle: 'verification', etat: 'a_faire', valeur: l.enLecture, detail: l.invisible }
      : statut === 'soumise'
      ? { cle: 'verification', etat: 'en_cours', valeur: l.dossier.soumise, detail: l.invisible }
      : { cle: 'verification', etat: 'a_faire', valeur: l.dossier[statut === 'validee' ? 'brouillon' : statut], detail: l.invisible };
  return [
    { cle: 'fiche', etat: 'fait', valeur: l.creee },
    d.prestationsActives === null
      ? { cle: 'prestations', etat: 'a_faire', valeur: l.enLecture }
      : d.prestationsActives > 0
        ? { cle: 'prestations', etat: 'fait', valeur: l.prestationsActives(d.prestationsActives) }
        : { cle: 'prestations', etat: 'a_faire', valeur: l.aucunePrestation, detail: l.ajouterPrestation },
    d.horairesPublies === null
      ? { cle: 'disponibilites', etat: 'conseille', valeur: l.enLecture }
      : d.horairesPublies
        ? { cle: 'disponibilites', etat: 'fait', valeur: l.horairesPublies }
        : { cle: 'disponibilites', etat: 'conseille', valeur: l.horairesAbsents, detail: l.aConfirmer },
    verification,
  ];
}

/** L'étape à proposer : la première à faire, sinon la première conseillée ; rien quand l'équipe a la main. */
export function prochaineEtape(etapes: Etape[]): Etape | null {
  return etapes.find((e) => e.etat === 'a_faire') ?? etapes.find((e) => e.etat === 'conseille') ?? null;
}

export const ICONES_ETAPE: Record<EtatEtape, NomIcone> = {
  fait: 'checkmark-circle',
  a_faire: 'ellipse-outline',
  en_cours: 'time-outline',
  conseille: 'remove-circle-outline',
  bloque: 'lock-closed-outline',
};
