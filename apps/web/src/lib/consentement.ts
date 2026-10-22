/**
 * Consentement aux cookies et traceurs facultatifs (22/10/2026). Une seule catégorie facultative :
 * la mesure d'audience et de performance du site (lib/mesure.ts). Le choix est gardé dans le cookie
 * `consentement` (lisible par le serveur, qui ne charge la mesure qu'après un accord), six mois,
 * puis redemandé. Les cookies nécessaires (session, langue, ce choix) ne demandent pas d'accord.
 */
export const COOKIE_CONSENTEMENT = 'consentement';

export type Consentement = 'mesure' | 'refus';

/** Six mois, puis la question est reposée. */
export const DUREE_CONSENTEMENT_JOURS = 182;

export function lireConsentement(valeur: string | undefined | null): Consentement | null {
  return valeur === 'mesure' || valeur === 'refus' ? valeur : null;
}

/** Événement qui rouvre le bandeau (lien « Gérer les cookies » du pied de page). */
export const EVENEMENT_COOKIES = 'presta:cookies';
