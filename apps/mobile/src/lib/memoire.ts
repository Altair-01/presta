/**
 * Dernière liste reçue pour le compte connecté, gardée en mémoire tant que
 * l'application reste ouverte : un écran s'affiche aussitôt avec ce qu'il
 * montrait, puis se met à jour. Rien n'est écrit sur l'appareil, et un autre
 * compte repart de zéro.
 */
export function memoireParCompte<T>() {
  let courant: { compte: string; valeur: T } | null = null;
  return {
    lire: (compte: string | undefined): T | null =>
      compte && courant?.compte === compte ? courant.valeur : null,
    garder: (compte: string, valeur: T) => {
      courant = { compte, valeur };
    },
  };
}
