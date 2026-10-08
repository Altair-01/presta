/**
 * Mesure d'audience et de performance du site (Vercel Web Analytics et Speed
 * Insights, components/Mesure.tsx) : ce qui part chez Vercel. Politique de
 * confidentialité, section 2.5.
 */

/**
 * Rien ne part tant que la politique de confidentialité n'est pas validée
 * (fondement à trancher par l'avocat, section 2.5) : l'activer, c'est régler
 * `MESURE_AUDIENCE=active` dans les variables du projet Vercel, puis redéployer.
 */
export const MESURE_ACTIVE = process.env.MESURE_AUDIENCE === 'active';

/** Identifiant dans une adresse : fiche, réservation, conversation, litige, prestation. */
const IDENTIFIANT = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi;

/**
 * L'adresse que reçoit Vercel : la page réduite à son modèle
 * (/prestataires/[id]), sans identifiant, recherche ni paramètre. L'espace
 * d'administration n'est pas mesuré : `null`, et rien ne part.
 */
export function adresseMesuree(adresse: string): string | null {
  try {
    const { origin, pathname } = new URL(adresse);
    if (/^\/admin(\/|$)/.test(pathname)) return null;
    // Une fiche a désormais une adresse lisible, tirée de son nom (08/10/2026) : réduite elle aussi.
    return origin + pathname.replace(IDENTIFIANT, '/[id]').replace(/^((?:\/en)?\/prestataires)\/(?!\[id\])[^/]+/, '$1/[fiche]');
  } catch {
    return null;
  }
}

/** Filtre `beforeSend` des deux outils : l'adresse réduite, ou rien. */
export function reduireEnvoi<E extends { url: string }>(envoi: E): E | null {
  const url = adresseMesuree(envoi.url);
  return url ? { ...envoi, url } : null;
}
