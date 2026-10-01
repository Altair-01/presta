/**
 * Adresse de retour après connexion ou lien envoyé par e-mail : un chemin de
 * ce site, jamais une autre origine. « //ailleurs.com » ou « /\ailleurs.com »
 * seraient lus par le navigateur comme un autre site (redirection ouverte).
 * Sans adresse de retour, on revient à l'accueil.
 */
export function destinationSure(valeur: string | null | undefined, repli = '/'): string {
  if (!valeur || !valeur.startsWith('/') || valeur.startsWith('//') || valeur.includes('\\')) return repli;
  try {
    const base = 'https://presta-konnect.invalid';
    const url = new URL(valeur, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : repli;
  } catch {
    return repli;
  }
}
