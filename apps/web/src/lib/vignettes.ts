/**
 * Vignettes des photos de fiche (ANO-035) : même nom, dossier « vignettes »,
 * plus grand côté 640 px. Les cartes les affichent au lieu de l'original de
 * 2000 px ; une photo envoyée avant (ou par une ancienne version de
 * l'application) n'en a pas, et l'image retombe sur l'original.
 */
export const COTE_VIGNETTE = 640;
const MARQUE = '/object/public/fiches/';

/**
 * Vignette WebP (15/11/2026) : une photo dont le nom finit par « -w.jpg » a aussi une vignette
 * WebP, plus légère, sous « vignettes/<nom>-w.webp ». Le nom le dit pour que les cartes sachent
 * laquelle demander sans essai raté : les photos d'avant, celles de l'application et celles d'un
 * navigateur qui n'écrit pas le WebP (Safari) n'ont que la vignette JPEG. L'original reste en
 * JPEG : le générateur d'images de partage ne lit pas le WebP (une photo WebP y sortait vide).
 */
export const MARQUE_WEBP = '-w';
const FIN_WEBP = `${MARQUE_WEBP}.jpg`;

/** « <uid>/<fichier> » → « <uid>/vignettes/<fichier> ». */
export function cheminVignette(chemin: string): string | null {
  const [uid, fichier, ...reste] = chemin.split('/');
  return uid && fichier && !reste.length ? `${uid}/vignettes/${fichier}` : null;
}

/** « <uid>/<nom>-w.jpg » → « <uid>/vignettes/<nom>-w.webp » ; rien pour une photo sans la marque. */
export function cheminVignetteWebp(chemin: string): string | null {
  const jpeg = chemin.endsWith(FIN_WEBP) ? cheminVignette(chemin) : null;
  return jpeg ? `${jpeg.slice(0, -'.jpg'.length)}.webp` : null;
}

/** Toutes les vignettes d'une photo, pour les effacer avec elle. */
export function cheminsVignettes(chemin: string): string[] {
  return [cheminVignette(chemin), cheminVignetteWebp(chemin)].filter((c): c is string => !!c);
}

/** L'adresse de la vignette à afficher : la WebP si la photo en a une, sinon la JPEG. */
export function vignette(url: string): string {
  const i = url.indexOf(MARQUE);
  if (i === -1) return url;
  const chemin = url.slice(i + MARQUE.length);
  const petite = cheminVignetteWebp(chemin) ?? cheminVignette(chemin);
  return petite ? url.slice(0, i + MARQUE.length) + petite : url;
}
