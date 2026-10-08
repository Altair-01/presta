import { track } from '@vercel/analytics';

/**
 * Événements de parcours (08/10/2026), pour la mesure Vercel (lib/mesure.ts) :
 * ils ne partent que si la mesure est active et que le navigateur ne refuse
 * pas le suivi (components/Mesure.tsx) ; sinon ils restent en mémoire et se
 * perdent. Jamais de texte saisi, de nom ni d'identifiant de personne : un
 * métier, une région, un nombre. NB : Vercel ne garde les événements
 * personnalisés que sur l'offre Pro.
 */
export type NomEvenement =
  | 'recherche'
  | 'fiche_vue'
  | 'clic_reserver'
  | 'reservation_commencee'
  | 'reservation_envoyee'
  | 'inscription'
  | 'inscription_prestataire';

type Valeur = string | number | boolean | null;

export function evenement(nom: NomEvenement, proprietes?: Record<string, Valeur>) {
  try {
    track(nom, proprietes);
  } catch {
    // La mesure ne doit jamais gêner le parcours.
  }
}
