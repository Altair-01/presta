import { useWindowDimensions } from 'react-native';
import { spacing } from '../theme';

/**
 * Mise en page selon la place disponible (format tablette, 11/10/2026).
 *
 * On ne regarde pas l'appareil mais la fenêtre : sur iPad, l'appli peut occuper
 * tout l'écran, la moitié ou un tiers (multitâche, fenêtres d'iPadOS 26). Au-delà
 * de 600 points de large, c'est la mise en page « tablette » : le contenu se
 * centre à une largeur de lecture, et les listes de prestataires passent en
 * colonnes. En dessous (iPhone, iPad partagé en tiers), rien ne change.
 */
export const SEUIL_TABLETTE = 600;

/** Largeur maximale du contenu : lecture (fiches, formulaires, fils) ou large (listes de cartes). */
export const LARGEUR = { lecture: 720, large: 1180 } as const;
export type Largeur = keyof typeof LARGEUR;

const CARTE_MIN = 300;
const ECART = spacing.md;

export function useMiseEnPage() {
  const { width, height } = useWindowDimensions();
  const tablette = width >= SEUIL_TABLETTE;
  /** Largeur utile d'un contenu de ce type, marges latérales déduites. */
  const largeurContenu = (l: Largeur = 'lecture') => (tablette ? Math.min(width, LARGEUR[l]) : width) - 2 * spacing.ecran;
  const utile = largeurContenu('large');
  const colonnes = tablette ? Math.max(1, Math.min(3, Math.floor((utile + ECART) / (CARTE_MIN + ECART)))) : 1;
  return {
    tablette,
    paysage: width > height,
    largeurFenetre: width,
    largeurContenu,
    /** Colonnes de cartes de prestataires : une sur téléphone, deux ou trois sur tablette. */
    colonnes,
    /** Largeur d'une carte quand il y a plusieurs colonnes. */
    largeurCarte: colonnes > 1 ? Math.floor((utile - (colonnes - 1) * ECART) / colonnes) : undefined,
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
