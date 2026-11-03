export type TexteJuridique = 'conditions' | 'confidentialite' | 'mentions-legales';
const CHEMINS = new Set(['/conditions', '/confidentialite', '/mentions-legales']);

/** La langue demandée par l'application ne concerne que les textes juridiques. */
export function langueTexteJuridique(chemin: string, choix: string | null): 'fr' | 'en' | null {
  return CHEMINS.has(chemin) && (choix === 'fr' || choix === 'en') ? choix : null;
}

export function adresseTexteJuridique(base: string, texte: TexteJuridique, langue: 'fr' | 'en'): string {
  return `${base}/${texte}?langue=${langue}`;
}
