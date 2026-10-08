import { cookies, headers } from 'next/headers';
import { langueDe, traduire, type Langue, type Variables } from '@presta/i18n';

/**
 * La langue de l'adresse pour une page publique qui existe dans les deux
 * langues (posée par le proxy, lib/seo.ts) ; ailleurs, le choix du visiteur
 * (cookie « langue »), sinon la première langue de son navigateur.
 */
export async function langueServeur(): Promise<Langue> {
  const adresse = (await headers()).get('x-langue-url');
  if (adresse === 'fr' || adresse === 'en') return adresse;
  const choix = (await cookies()).get('langue')?.value;
  if (choix === 'fr' || choix === 'en') return choix;
  const accepte = (await headers()).get('accept-language') ?? '';
  return langueDe(accepte.split(',')[0]);
}

/** `t()` pour un composant serveur. */
export async function tServeur() {
  const langue = await langueServeur();
  return (texte: string, variables?: Variables) => traduire(langue, texte, variables);
}

/** Outils de langue pour un composant serveur. */
export async function outilsServeur() {
  const { outils } = await import('./outils');
  return outils(await langueServeur());
}
