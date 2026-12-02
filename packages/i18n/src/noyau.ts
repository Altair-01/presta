/**
 * Noyau des langues, sans le dictionnaire anglais de l'interface (170 Ko) : le navigateur du site
 * l'importe, et ne reçoit ce dictionnaire que sur une page en anglais (`ajouterDictionnaire`,
 * appelé par le fournisseur de langue ; PERF-01, audit du 16/10/2026). Le serveur du site et
 * l'application importent `index.ts`, qui l'ajoute d'office.
 */
import { catalogueEn } from './catalogue-en';
import { modelesEn } from './modeles-en';

export type Langue = 'fr' | 'en';
export const LANGUES: { code: Langue; nom: string }[] = [
  { code: 'fr', nom: 'Français' },
  { code: 'en', nom: 'English' },
];

export type Variables = Record<string, string | number>;

const dictionnaires: Record<Langue, Record<string, string>> = { fr: {}, en: { ...catalogueEn } };

/** Ajoute des traductions à une langue (le dictionnaire de l'interface, chargé à part). */
export function ajouterDictionnaire(langue: Langue, dictionnaire: Record<string, string>): void {
  if (langue === 'fr') return;
  Object.assign(dictionnaires[langue], dictionnaire);
}

/** « Bonjour {nom} » + { nom: 'Awa' } → « Bonjour Awa ». */
export function interpoler(texte: string, variables?: Variables): string {
  if (!variables) return texte;
  return texte.replace(/\{(\w+)\}/g, (entier, nom) =>
    nom in variables ? String(variables[nom]) : entier,
  );
}

/** Traduit un texte français dans la langue demandée. */
export function traduire(langue: Langue, texte: string, variables?: Variables): string {
  return interpoler(dictionnaires[langue][texte] ?? texte, variables);
}

/** Tous les textes traduits, pour l'outil de vérification. */
export function textesTraduits(langue: Langue): string[] {
  return Object.keys(dictionnaires[langue]);
}

/** Langue d'un code système (« en-US », « fr_SN ») : l'anglais, sinon le français. */
export function langueDe(code: string | null | undefined): Langue {
  return (code ?? '').toLowerCase().startsWith('en') ? 'en' : 'fr';
}

/** Locale des formats de date et de nombre. */
export function localeDe(langue: Langue): string {
  return langue === 'en' ? 'en-GB' : 'fr-FR';
}

/** « 150 000 FCFA » en français, « 150,000 FCFA » en anglais. */
export function montant(langue: Langue, valeur: number): string {
  const nombre = valeur.toLocaleString(localeDe(langue)).replace(/[  ]/g, ' ');
  return `${nombre} FCFA`;
}

/**
 * Libellé du catalogue (famille ou métier) dans la langue demandée. Les
 * libellés viennent de la base, en français ; le reste du texte d'un
 * prestataire (titre, description) est le sien et n'est pas traduit.
 */
export function libelleCatalogue(langue: Langue, label: string | null | undefined): string {
  if (!label) return '';
  return langue === 'en' ? catalogueEn[label] ?? label : label;
}

/**
 * Texte d'un modèle de métier (question, aide, choix, option, unité, réponse
 * oui / non) dans la langue demandée. Un texte que le prestataire a réécrit
 * n'est pas dans le dictionnaire : il s'affiche tel qu'il l'a écrit.
 */
export function libelleModele(langue: Langue, texte: string | null | undefined): string {
  if (!texte) return '';
  return langue === 'en' ? modelesEn[texte] ?? traduire(langue, texte) : texte;
}

/** Heure d'un créneau, en minutes depuis minuit : « 14h00 » en français, « 14:00 » en anglais. */
export function heure(langue: Langue, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, '0');
  return langue === 'en' ? `${String(h).padStart(2, '0')}:${m}` : `${h}h${m}`;
}

/** Durée en minutes : « 45 min », « 2 h », « 1 h 30 » en français, « 1 h 30 min » en anglais. */
export function duree(langue: Langue, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return langue === 'en' ? `${h} h ${m} min` : `${h} h ${String(m).padStart(2, '0')}`;
}

const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * La recherche du serveur porte sur les libellés français. Un terme saisi en
 * anglais (« plumb », « Hairdresser ») est ramené au métier français qu'il
 * désigne ; sinon il part tel quel (nom d'entreprise, quartier…).
 */
export function termeDeRecherche(langue: Langue, terme: string): string {
  const saisie = sansAccent(terme.trim());
  if (langue !== 'en' || saisie.length < 3) return terme;
  const trouve = Object.entries(catalogueEn).find(([, anglais]) => sansAccent(anglais).includes(saisie));
  return trouve ? trouve[0] : terme;
}

/**
 * Adresse lisible tirée d'un texte : minuscules, sans accent, mots reliés par
 * des tirets (« Décorateur / décoratrice » → « decorateur-decoratrice »). Même
 * règle que `public.slugifier` en base.
 */
export function slugifier(texte: string): string {
  return sansAccent(texte)
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export { texteNotification, type TextesNotification } from './notifications';
