/**
 * Espacement, rayons, élévation et verre — refonte 2026.
 *
 * Usages de référence : marge d'écran 20, gouttière entre cartes 12, entre
 * blocs 24, entre sections 32. Rayon intérieur = rayon extérieur − padding.
 */
export const spacing = {
  xxs: 4, // interstice icône-texte
  xs: 8, // lignes d'un même bloc
  sm: 12, // gouttière entre cartes
  md: 16, // padding interne de carte
  ecran: 20, // marge d'écran
  lg: 24, // entre blocs
  xl: 32, // entre sections
  xxl: 40, // avant un CTA isolé
  xxxl: 48, // respiration d'état vide
} as const;

export const radius = {
  chip: 8,
  champ: 12,
  carte: 16,
  feuille: 20,
  conteneur: 28,
  pilule: 999,
} as const;

/** Hauteur des contrôles et cible tactile minimale. */
export const size = {
  bouton: 50,
  cible: 44,
  tabBar: 64,
  /** Marge basse des écrans racine, pour passer sous la tab bar flottante. */
  sousTabBar: 104,
} as const;

/**
 * Mise en page adaptative (iPad, 12/10/2026). Tout se décide sur la largeur de
 * la fenêtre, jamais sur le modèle : un iPad partagé en tiers est un téléphone,
 * un iPad en paysage est « large ».
 * - compact (< tablette) : la mise en page iPhone, inchangée ;
 * - tablette (≥ 600) : contenu centré à une largeur de lecture, cartes en grille ;
 * - large (≥ 900) : deux panneaux là où ils servent (messagerie, fiche).
 */
export const mise = {
  seuilTablette: 600,
  seuilLarge: 900,
  /** Largeur maximale d'un contenu à lire : fiche, formulaire, fil, réglages. */
  lecture: 720,
  /** Largeur maximale d'une page de cartes : accueil, résultats, favoris. */
  large: 1180,
  /** Largeur minimale d'une carte de prestataire avant de passer à moins de colonnes. */
  carteMin: 300,
  /** Largeur minimale d'une tuile de catégorie. */
  tuileMin: 150,
  /** Panneau de gauche d'une vue à deux panneaux (liste des conversations). */
  panneau: 360,
  /** Feuilles et fenêtres sur tablette. */
  feuille: 560,
} as const;

/**
 * En sombre, l'élévation se lit par la clarté du fond, pas par l'ombre. En
 * clair, l'inverse : les fonds restent proches, les ombres portent.
 */
export const elevation = {
  eleve: { shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  flottant: { shadowOpacity: 0.5, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
} as const;

/**
 * Trois recettes de Liquid Glass, pas une de plus. Réservées à la navigation,
 * aux contrôles flottants et aux feuilles : le contenu reste opaque.
 * `intensite` suit l'échelle d'expo-blur (0–100).
 */
export const glass = {
  navigation: { intensite: 60, opacite: 0.72 },
  controle: { intensite: 50, opacite: 0.78 },
  feuille: { intensite: 80, opacite: 0.88 },
} as const;

export const motion = {
  pousseeEcran: 320,
  ouvertureFeuille: 380,
  changementOnglet: 180,
  apparitionListe: 220,
} as const;
