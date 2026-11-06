import * as WebBrowser from 'expo-web-browser';
import { ADRESSE_SITE_PUBLIC, adresseTexteJuridique, type TexteJuridique } from '@presta/schemas';
import { langue } from './langue';

export type { TexteJuridique } from '@presta/schemas';

/**
 * Les textes juridiques vivent sur le site (une seule version, celle que l'on
 * relit) ; l'application les ouvre dans le navigateur intégré, sans quitter
 * l'écran en cours.
 */
export function ouvrirTexteJuridique(texte: TexteJuridique, version?: string): Promise<unknown> {
  // `version` : une version précédente, consultable pendant la transition (/conditions/0.4).
  return WebBrowser.openBrowserAsync(adresseTexteJuridique(ADRESSE_SITE_PUBLIC, texte, langue(), version), {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  });
}
