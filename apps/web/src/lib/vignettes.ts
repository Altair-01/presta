/**
 * Vignettes des photos de fiche (ANO-035) : même nom, dossier « vignettes »,
 * plus grand côté 640 px. Les cartes les affichent au lieu de l'original de
 * 2000 px ; une photo envoyée avant (ou par une ancienne version de
 * l'application) n'en a pas, et l'image retombe sur l'original.
 */
export const COTE_VIGNETTE = 640;
const MARQUE = '/object/public/fiches/';

/** « <uid>/<fichier> » → « <uid>/vignettes/<fichier> ». */
export function cheminVignette(chemin: string): string | null {
  const [uid, fichier, ...reste] = chemin.split('/');
  return uid && fichier && !reste.length ? `${uid}/vignettes/${fichier}` : null;
}

export function vignette(url: string): string {
  const i = url.indexOf(MARQUE);
  if (i === -1) return url;
  const petite = cheminVignette(url.slice(i + MARQUE.length));
  return petite ? url.slice(0, i + MARQUE.length) + petite : url;
}
