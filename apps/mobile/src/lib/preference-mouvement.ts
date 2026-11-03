/**
 * Suivi de « Réduire les animations », sans React ni React Native : la source est passée en
 * paramètre (`AccessibilityInfo` dans l'appli, une imitation dans les tests).
 *
 * Deux réponses asynchrones peuvent se croiser (revue Codex du 03/11/2026) :
 * - la lecture initiale part avant un changement de réglage et arrive après lui : elle est
 *   périmée, on l'ignore — sinon les animations reprendraient juste après que la personne les
 *   a réduites ;
 * - une réponse arrive après le désabonnement (écran quitté) : elle ne touche plus à rien, ni à
 *   l'écran ni à la valeur partagée.
 * Une lecture qui échoue garde la dernière valeur connue.
 */
export interface SourcePreferenceMouvement {
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(evenement: 'reduceMotionChanged', rappel: (reduit: boolean) => void): { remove(): void };
}

// Dernière valeur connue, partagée : un écran monté après la première lecture part de la bonne
// valeur au lieu de supposer « animations permises » le temps de la requête.
let reduitConnu = false;

export function preferenceMouvementConnue(): boolean {
  return reduitConnu;
}

/** S'abonne au réglage ; rend la fonction de désabonnement. */
export function suivrePreferenceMouvement(
  source: SourcePreferenceMouvement,
  surChangement: (reduit: boolean) => void,
): () => void {
  let actif = true;
  let changementRecu = false;
  const suivre = (reduit: boolean) => {
    if (!actif) return;
    reduitConnu = reduit;
    surChangement(reduit);
  };
  const abonnement = source.addEventListener('reduceMotionChanged', (reduit) => {
    changementRecu = true;
    suivre(reduit);
  });
  source.isReduceMotionEnabled().then(
    (reduit) => {
      if (!changementRecu) suivre(reduit);
    },
    () => {
      // Lecture impossible : la dernière valeur connue reste en place.
    },
  );
  return () => {
    actif = false;
    abonnement.remove();
  };
}
