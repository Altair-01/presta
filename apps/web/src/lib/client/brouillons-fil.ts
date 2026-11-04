/** Brouillons privés en mémoire, isolés par compte et fil ; jamais persistés sur disque. */
const textes = new Map<string, string>();
const abonnes = new Set<() => void>();
let generation = 0;
const cle = (compte: string, fil: string) => JSON.stringify([compte, fil]);

export function lireBrouillon(compte: string, fil: string) { return textes.get(cle(compte, fil)) ?? ''; }
export function ecrireBrouillon(compte: string, fil: string, texte: string) {
  if (texte) textes.set(cle(compte, fil), texte); else textes.delete(cle(compte, fil));
  abonnes.forEach((f) => f());
}
export function viderBrouillons() {
  generation += 1;
  textes.clear();
  abonnes.forEach((f) => f());
}
export function suivreBrouillons(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f); }; }

/** Le succès nettoie le fil envoyé même après un détour, sauf effacement de session entre-temps. */
export function apresEnvoiBrouillon(compte: string, fil: string, original: string) {
  const depart = generation;
  return () => {
    if (depart !== generation) return;
    const courant = lireBrouillon(compte, fil);
    if (courant.startsWith(original)) ecrireBrouillon(compte, fil, courant.slice(original.length));
  };
}
