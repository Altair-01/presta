import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { reloadAppAsync } from 'expo';
import { LANGUES, duree, heure, langueDe, libelleCatalogue, libelleModele, localeDe, montant, traduire, type Langue, type Variables } from '@presta/i18n';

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

/**
 * Texte d'un modèle de métier (question, aide, choix, option, unité, réponse
 * oui / non) dans la langue de l'interface. Ce que le prestataire a réécrit
 * s'affiche tel quel.
 */
export function tm(texte: string | null | undefined): string {
  return libelleModele(courante, texte);
}

/**
 * Libellé du catalogue (famille, métier) — et titre d'une prestation resté
 * celui de son métier, comme à sa création. Un titre personnalisé s'affiche
 * tel qu'il a été écrit.
 */
export function tc(label: string | null | undefined): string {
  return libelleCatalogue(courante, label);
}

/** « 14h00 » / « 14:00 », en minutes depuis minuit. */
export function heureLue(minutes: number): string {
  return heure(courante, minutes);
}

/** « 1 h 30 » / « 1 h 30 min ». */
export function dureeLue(minutes: number): string {
  return duree(courante, minutes);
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
