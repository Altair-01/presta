import { useWindowDimensions } from 'react-native';
import { mise, spacing } from '../theme';

/**
 * Mise en page selon la place disponible (tablette, 11 puis 12/10/2026).
 *
 * On regarde la fenêtre, pas l'appareil : sur iPad, l'appli peut occuper tout
 * l'écran, la moitié ou un tiers (multitâche, fenêtres d'iPadOS 26). Seuils et
 * largeurs dans les jetons (`mise`, @presta/design-tokens) :
 * - en dessous de `seuilTablette`, la mise en page iPhone, inchangée ;
 * - au-delà, contenu centré, cartes en grille dont le nombre de colonnes suit
 *   la largeur réelle et la largeur minimale d'une carte ;
 * - au-delà de `seuilLarge`, deux panneaux là où ils servent.
 */
export const SEUIL_TABLETTE = mise.seuilTablette;
export const LARGEUR = { lecture: mise.lecture, large: mise.large } as const;
export type Largeur = keyof typeof LARGEUR;

const ECART: number = spacing.md;

/**
 * Combien de colonnes de largeur au moins `min` tiennent dans `utile`, et leur
 * largeur. Avec `nombre` (éléments à placer), les rangées sont équilibrées :
 * 8 tuiles sur 6 colonnes possibles donnent 4 + 4, pas 6 + 2 orphelines.
 */
export function grille(utile: number, min: number, max = 4, ecart: number = ECART, nombre?: number) {
  let colonnes = Math.max(1, Math.min(max, Math.floor((utile + ecart) / (min + ecart))));
  if (nombre && nombre > colonnes) colonnes = Math.ceil(nombre / Math.ceil(nombre / colonnes));
  return { colonnes, largeur: Math.floor((utile - (colonnes - 1) * ecart) / colonnes), ecart };
}

export function useMiseEnPage() {
  const { width, height } = useWindowDimensions();
  const tablette = width >= mise.seuilTablette;
  const large = width >= mise.seuilLarge;
  /** Largeur utile d'un contenu de ce type, marges latérales déduites. */
  const largeurContenu = (l: Largeur = 'lecture') => (tablette ? Math.min(width, LARGEUR[l]) : width) - 2 * spacing.ecran;
  const cartes = tablette ? grille(largeurContenu('large'), mise.carteMin, 3) : { colonnes: 1, largeur: 0, ecart: ECART };
  return {
    tablette,
    large,
    paysage: width > height,
    largeurFenetre: width,
    largeurContenu,
    /** Colonnes de cartes de prestataires : une sur téléphone, deux ou trois sur tablette. */
    colonnes: cartes.colonnes,
    /** Largeur d'une carte quand il y a plusieurs colonnes. */
    largeurCarte: cartes.colonnes > 1 ? cartes.largeur : undefined,
    ecart: ECART,
  };
}

/**
 * Une feuille (filtres, date, région, signalement) : sur téléphone, collée en bas
 * et montée du bas ; sur tablette, une fenêtre au milieu de l'écran, aux quatre
 * coins arrondis, qui apparaît en fondu — l'usage de l'iPad.
 */
export function useFeuille(rayon: number) {
  const { tablette } = useMiseEnPage();
  return {
    tablette,
    animation: (tablette ? 'fade' : 'slide') as 'fade' | 'slide',
    style: tablette ? ({ marginBottom: 'auto', borderRadius: rayon, maxHeight: '85%' } as const) : undefined,
  };
}
