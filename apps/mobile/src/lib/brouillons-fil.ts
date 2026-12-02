// Brouillons privés en mémoire : conservés entre écrans, jamais écrits sur disque.
// Une déconnexion ou un changement de compte les efface ; un arrêt du processus aussi.
const brouillons = new Map<string, string>();
const ecouteurs = new Set<() => void>();
// Compte les effacements : une fin d'envoi partie avant n'écrit plus rien.
let epoque = 0;
const cle = (compte: string, conversation: string) => `${compte}:${conversation}`;

export const lireBrouillonFil = (compte: string, conversation: string) => brouillons.get(cle(compte, conversation)) ?? '';
export function garderBrouillonFil(compte: string, conversation: string, texte: string) {
  const id = cle(compte, conversation);
  if (texte) brouillons.set(id, texte); else brouillons.delete(id);
  ecouteurs.forEach((ecouter) => ecouter());
}
export function viderBrouillonsFil() {
  epoque += 1;
  brouillons.clear();
  ecouteurs.forEach((ecouter) => ecouter());
}
/**
 * À appeler au départ d'un envoi ; la fonction rendue, une fois le message parti,
 * retire le texte envoyé du brouillon et garde ce qui a été tapé pendant l'attente.
 * Elle lit le brouillon réel (pas une copie de l'écran) et ne fait rien si les
 * brouillons ont été effacés entre-temps (déconnexion, changement de compte).
 */
export function apresEnvoiBrouillonFil(compte: string, conversation: string) {
  const depart = epoque;
  return (envoye: string) => {
    if (depart !== epoque) return;
    const courant = lireBrouillonFil(compte, conversation);
    garderBrouillonFil(compte, conversation, courant.startsWith(envoye) ? courant.slice(envoye.length).trimStart() : courant);
  };
}
export function suivreBrouillonsFil(ecouter: () => void) {
  ecouteurs.add(ecouter);
  return () => { ecouteurs.delete(ecouter); };
}
