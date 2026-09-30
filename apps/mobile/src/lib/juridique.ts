import * as WebBrowser from 'expo-web-browser';
import { ADRESSE_SITE_PUBLIC } from '@presta/schemas';

export type TexteJuridique = 'conditions' | 'confidentialite' | 'mentions-legales';

/**
 * Les textes juridiques vivent sur le site (une seule version, celle que l'on
 * relit) ; l'application les ouvre dans le navigateur intégré, sans quitter
 * l'écran en cours.
 */
export function ouvrirTexteJuridique(texte: TexteJuridique): Promise<unknown> {
  return WebBrowser.openBrowserAsync(`${ADRESSE_SITE_PUBLIC}/${texte}`, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  });
}
