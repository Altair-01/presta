import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import { File } from 'expo-file-system';
import { t } from './langue';

export const TYPE_PDF = 'application/pdf';

/** Un PDF prêt à partir : son contenu et le nom que la personne lui connaît. */
export type DocumentPdf = { octets: Uint8Array; nom: string };

/** Vrai si le fichier stocké est un PDF : l'extension suit toujours le type réel. */
export function estPdf(chemin: string | null | undefined): boolean {
  return !!chemin && chemin.toLowerCase().endsWith('.pdf');
}

/**
 * Choix d'un PDF dans les fichiers du téléphone (ou iCloud, Drive…), contrôlé
 * avant l'envoi : un fichier qui ne commence pas par l'en-tête d'un PDF est
 * refusé, quel que soit son nom. Renvoie `null` si la personne renonce, ou le
 * message d'erreur à afficher.
 */
export async function choisirPdf(tailleMax: number): Promise<DocumentPdf | { erreur: string } | null> {
  const resultat = await DocumentPicker.getDocumentAsync({ type: TYPE_PDF, copyToCacheDirectory: true });
  if (resultat.canceled) return null;
  const choisi = resultat.assets[0];

  const mo = Math.round(tailleMax / (1024 * 1024));
  if (choisi.size && choisi.size > tailleMax) return { erreur: t('Document trop lourd : {n} Mo au maximum.', { n: mo }) };

  const octets = await new File(choisi.uri).bytes();
  if (octets.byteLength > tailleMax) return { erreur: t('Document trop lourd : {n} Mo au maximum.', { n: mo }) };
  const entete = String.fromCharCode(...octets.subarray(0, 5));
  if (entete !== '%PDF-') return { erreur: t('Ce fichier n’est pas un PDF lisible.') };

  // Le nom reste lisible par l'autre partie, sans ce qu'il pourrait porter de chemin.
  const nom = (choisi.name || 'document.pdf').split('/').pop()!.slice(0, 120);
  return { octets, nom };
}

/**
 * Ouvre un document dans le navigateur intégré, qui sait lire un PDF sans
 * quitter l'application. L'adresse est une URL signée, de courte durée.
 */
export async function ouvrirDocument(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}
