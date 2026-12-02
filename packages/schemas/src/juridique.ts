export type TexteJuridique = 'conditions' | 'confidentialite' | 'mentions-legales' | 'cookies';
/** Textes dont une version précédente reste consultable (le détail des cookies n'existe qu'en 0.5). */
export type TexteArchive = Exclude<TexteJuridique, 'cookies'>;
// Un texte, ou une version précédente d'un texte (/conditions/0.4, 06/11/2026).
const CHEMINS = /^\/(?:(?:conditions|confidentialite|mentions-legales)(?:\/\d+\.\d+)?|cookies)$/;

/**
 * Version précédente des textes, consultable pendant la transition (docs/legal/archives/,
 * docs/legal/annonce-0.5.md) : l'annonce y renvoie. `scripts/juridique.mjs` refuse un écart avec
 * les archives publiées.
 */
export const VERSION_PRECEDENTE = '0.4';

/** La langue demandée par l'application ne concerne que les textes juridiques. */
export function langueTexteJuridique(chemin: string, choix: string | null): 'fr' | 'en' | null {
  return CHEMINS.test(chemin) && (choix === 'fr' || choix === 'en') ? choix : null;
}

export function adresseTexteJuridique(base: string, texte: TexteJuridique, langue: 'fr' | 'en', version?: string): string {
  return `${base}/${texte}${version && texte !== 'cookies' ? `/${version}` : ''}?langue=${langue}`;
}
