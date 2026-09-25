import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { reloadAppAsync } from 'expo';
import { LANGUES, langueDe, localeDe, montant, traduire, type Langue, type Variables } from '@presta/i18n';

const CLE = 'presta.langue';

function lireChoix(): Langue | null {
  try {
    const v = SecureStore.getItem(CLE);
    return v === 'fr' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}

/**
 * Langue de l'interface : celle choisie dans les réglages, sinon celle du
 * téléphone.
 *
 * Elle est lue de façon synchrone, avant tout autre module : les libellés
 * calculés au chargement (statuts, onglets, pièces justificatives…) naissent
 * donc déjà dans la bonne langue. Changer de langue relance l'application,
 * qui recalcule tout ; c'est un réglage qu'on ne touche pas tous les jours.
 */
const courante: Langue = lireChoix() ?? langueDe(Intl.DateTimeFormat().resolvedOptions().locale);

/** Texte français → texte dans la langue de l'interface. */
export function t(texte: string, variables?: Variables): string {
  return traduire(courante, texte, variables);
}

export function langue(): Langue {
  return courante;
}

/** « fr-FR » ou « en-GB », pour les dates et les nombres. */
export function locale(): string {
  return localeDe(courante);
}

/** « 150 000 FCFA » / « 150,000 FCFA ». */
export function fcfa(valeur: number): string {
  return montant(courante, valeur);
}

/** Mémorise la langue et relance l'application pour l'appliquer partout. */
export async function choisirLangue(l: Langue) {
  if (l === courante) return;
  SecureStore.setItem(CLE, l);
  await reloadAppAsync(l === 'en' ? 'Language changed' : 'Langue changée');
}

/** « Français » ou « English » : chaque langue se nomme dans sa propre langue. */
export function nomLangue(): string {
  return LANGUES.find((l) => l.code === courante)?.nom ?? courante;
}

/** Feuille de choix de la langue, depuis les réglages ou le profil. */
export function proposerLangues() {
  Alert.alert(t('Langue'), t('L’application redémarre pour appliquer la langue choisie.'), [
    ...LANGUES.map((l) => ({ text: l.nom, onPress: () => void choisirLangue(l.code) })),
    { text: t('Annuler'), style: 'cancel' as const },
  ]);
}
