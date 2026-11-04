// Brouillons privés en mémoire : conservés entre écrans, jamais écrits sur disque.
// Une déconnexion ou un changement de compte les efface ; un arrêt du processus aussi.
const brouillons = new Map<string, string>();
const ecouteurs = new Set<() => void>();
const cle = (compte: string, conversation: string) => `${compte}:${conversation}`;

export const lireBrouillonFil = (compte: string, conversation: string) => brouillons.get(cle(compte, conversation)) ?? '';
export function garderBrouillonFil(compte: string, conversation: string, texte: string) {
  const id = cle(compte, conversation);
  if (texte) brouillons.set(id, texte); else brouillons.delete(id);
  ecouteurs.forEach((ecouter) => ecouter());
}
export function viderBrouillonsFil() {
  brouillons.clear();
  ecouteurs.forEach((ecouter) => ecouter());
}
export function suivreBrouillonsFil(ecouter: () => void) {
  ecouteurs.add(ecouter);
  return () => { ecouteurs.delete(ecouter); };
}
