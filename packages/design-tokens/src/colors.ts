/**
 * Palettes Presta Konnect — refonte 2026.
 *
 * Deux palettes conçues séparément : le clair n'est pas une inversion du
 * sombre (ses fonds partent du blanc, et le rose s'y assombrit pour porter un
 * libellé blanc). Rôles sémantiques uniquement : un écran ne référence jamais
 * une teinte, il référence un usage.
 *
 * Règles de la maquette :
 * - un seul élément d'action par écran — rose en sombre, émeraude en clair (rôle `cta`) :
 *   le CTA ou l'onglet actif, jamais les deux ;
 * - le laiton porte la confiance (badge vérifié, tarif), rien d'autre ;
 * - aucun état signalé par la seule couleur.
 */
export interface StatutCouleurs {
  fond: string;
  bordure: string;
  texte: string;
}

export interface Palette {
  fond: string;
  surface: string;
  /** Sombre : surface élevée. Clair : surface creusée (champs, rangées). */
  surfaceAlt: string;
  surfaceHaute: string;

  texte: string;
  texteSecondaire: string;
  texteTertiaire: string;
  texteDesactive: string;

  cta: string;
  ctaPresse: string;
  /** Libellé posé sur l'action (rose en sombre, émeraude en clair) : indigo en sombre, blanc en clair. */
  surCta: string;
  laiton: string;
  laitonTexte: string;
  /** Fond teinté laiton (pastille d'initiale des catégories). */
  laitonVoile: string;
  /** Libellé posé sur le laiton plein (badge vérifié). */
  surLaiton: string;

  succes: string;
  avertissement: string;
  erreur: string;
  info: string;

  separateur: string;
  bordure: string;

  statuts: Record<
    'en_attente' | 'confirmee' | 'refusee' | 'annulee' | 'terminee' | 'expiree',
    StatutCouleurs
  >;
  jours: Record<'passe' | 'libre' | 'pris' | 'choisi', StatutCouleurs>;
  /** Teinte de fond du verre, avant flou (voir `glass`). */
  verre: string;
  ombre: string;
  /** Fond assombri derrière une feuille ou une fenêtre centrée. */
  voile: string;

  /** Dégradé de l'action principale, de gauche à droite (orange : réservé au logo et au CTA). */
  degrade: readonly [string, string];
  /** Mot accentué d'un titre, onglet actif. */
  accent: string;
  /** Liens texte (« Tout voir »). */
  lien: string;
  /** Ce qui atteste : fond du badge « Vérifié ». */
  soleil: string;
  /** Fonds des tuiles de catégorie, dans l'ordre. */
  tuiles: readonly string[];
}

export const dark: Palette = {
  fond: '#0D1133',
  surface: '#161C4C',
  surfaceAlt: '#1F2660',
  surfaceHaute: '#242C6E',

  texte: '#F4EFE3',
  texteSecondaire: '#BDB5A4',
  // ≥ 4,5:1 sur toutes les surfaces sombres (WCAG AA, audit du 01/10/2026).
  texteTertiaire: '#A09B8C',
  texteDesactive: '#565A7A',

  cta: '#DE4F77',
  ctaPresse: '#C84268',
  surCta: '#0D1133',
  laiton: '#C9A04B',
  laitonTexte: '#E0C084',
  laitonVoile: 'rgba(201,160,75,0.18)',
  surLaiton: '#0D1133',

  succes: '#5FBF8B',
  avertissement: '#E0B04B',
  erreur: '#E08A8A',
  info: '#8AB6E0',

  separateur: 'rgba(244,239,227,0.12)',
  bordure: 'rgba(244,239,227,0.20)',

  statuts: {
    en_attente: { fond: 'rgba(201,160,75,0.18)', bordure: '#C9A04B', texte: '#E0C084' },
    confirmee: { fond: 'rgba(95,191,139,0.16)', bordure: '#5FBF8B', texte: '#5FBF8B' },
    refusee: { fond: 'rgba(224,138,138,0.14)', bordure: '#E08A8A', texte: '#E08A8A' },
    annulee: { fond: 'transparent', bordure: 'rgba(244,239,227,0.30)', texte: '#BDB5A4' },
    expiree: { fond: 'transparent', bordure: 'rgba(244,239,227,0.30)', texte: '#BDB5A4' },
    terminee: { fond: '#242C6E', bordure: '#343E8E', texte: '#BDB5A4' },
  },
  jours: {
    passe: { fond: 'transparent', bordure: 'rgba(244,239,227,0.10)', texte: '#8C8778' },
    libre: { fond: '#242C6E', bordure: '#C9A04B', texte: '#F4EFE3' },
    pris: { fond: 'transparent', bordure: 'rgba(224,138,138,0.55)', texte: '#E08A8A' },
    choisi: { fond: '#DE4F77', bordure: '#DE4F77', texte: '#0D1133' },
  },
  verre: 'rgba(22,28,76,0.72)',
  ombre: '#000000',
  voile: 'rgba(5,7,24,0.6)',
  degrade: ['#DE4F77', '#DE4F77'],
  accent: '#DE4F77',
  lien: '#E0C084',
  soleil: '#C9A04B',
  tuiles: ['#161C4C', '#1F2660', '#242C6E'],
};

/**
 * Clair « Émeraude » (12/10/2026) : celui du site (`apps/web/src/app/globals.css`), repris
 * dans l'application. L'émeraude porte l'action (rôle `cta`, ex-rose), le laiton la confiance.
 */
export const light: Palette = {
  fond: '#F6F8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#ECF1EC',
  surfaceHaute: '#E2EAE3',

  texte: '#0D1133',
  texteSecondaire: '#4A4F7A',
  // ≥ 4,5:1 sur fond, surface et surface creusée (WCAG AA), comme `--creme-3` du site.
  texteTertiaire: '#5D6286',
  texteDesactive: '#A3A8BE',

  cta: '#0F7A5A',
  ctaPresse: '#0B5E45',
  surCta: '#FFFFFF',
  laiton: '#C9A04B',
  laitonTexte: '#8A6B1F',
  laitonVoile: '#F7F0DE',
  surLaiton: '#0D1133',

  succes: '#1F7A4F',
  avertissement: '#8A6B1F',
  erreur: '#B04A4A',
  info: '#1C6E86',

  separateur: 'rgba(13,40,30,0.09)',
  bordure: 'rgba(13,40,30,0.18)',

  statuts: {
    en_attente: { fond: '#F7F0DE', bordure: '#C9A04B', texte: '#8A6B1F' },
    confirmee: { fond: '#E4F3EA', bordure: '#2E9463', texte: '#1F7A4F' },
    refusee: { fond: '#FBEDED', bordure: '#C25C5C', texte: '#B04A4A' },
    annulee: { fond: '#FFFFFF', bordure: 'rgba(13,40,30,0.22)', texte: '#4A4F7A' },
    expiree: { fond: '#FFFFFF', bordure: 'rgba(13,40,30,0.22)', texte: '#4A4F7A' },
    terminee: { fond: '#ECF1EC', bordure: 'rgba(13,40,30,0.16)', texte: '#4A4F7A' },
  },
  jours: {
    passe: { fond: 'transparent', bordure: 'rgba(13,40,30,0.14)', texte: '#5D6286' },
    libre: { fond: '#F7F0DE', bordure: '#C9A04B', texte: '#0D1133' },
    pris: { fond: 'transparent', bordure: '#C25C5C', texte: '#B04A4A' },
    choisi: { fond: '#0F7A5A', bordure: '#0F7A5A', texte: '#FFFFFF' },
  },
  verre: 'rgba(255,255,255,0.78)',
  // Teinte d'ombre déjà atténuée : les opacités d'`elevation` sont réglées pour le sombre.
  ombre: 'rgba(13,40,30,0.35)',
  voile: 'rgba(13,17,51,0.32)',
  degrade: ['#0F7A5A', '#0F7A5A'],
  accent: '#0F7A5A',
  lien: '#0B5E45',
  soleil: '#C9A04B',
  tuiles: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
};

/**
 * Clair « Orange charte » (12/10/2026, handoff « 2a Orange ») : fond crème, cartes blanches,
 * texte brun, dégradé orange réservé au logo et à l'action principale, jaune soleil pour ce
 * qui atteste (vérifié), vert pour « libre » seulement. Le libellé posé sur le dégradé est
 * brun (`surCta`) : en blanc, le contraste tombe à 2,1:1.
 */
export const orange: Palette = {
  fond: '#FFFAF5',
  surface: '#FFFFFF',
  surfaceAlt: '#FFF4E6',
  surfaceHaute: '#FFE5D6',

  texte: '#35150F',
  texteSecondaire: '#80665B',
  // Le handoff donne #8A7A72 (onglets inactifs) : 4,2:1 sur le fond, sous le seuil AA.
  // Assombri à 4,6:1 pour tout texte tertiaire.
  texteTertiaire: '#7D6A61',
  texteDesactive: '#C4B4AA',

  cta: '#FF6B3D',
  ctaPresse: '#F05A2E',
  surCta: '#35150F',
  // Le rôle « laiton » (confiance) passe au jaune soleil ; son texte (tarifs, mentions de
  // confiance) en brun ambré, distinct du lien brique (6:1 sur le fond).
  laiton: '#FFCA57',
  laitonTexte: '#8A5410',
  laitonVoile: '#FFF1CF',
  surLaiton: '#35150F',

  succes: '#1F7A4F',
  avertissement: '#9A5A12',
  erreur: '#B04A4A',
  info: '#2C5A96',

  separateur: 'rgba(53,21,15,0.08)',
  bordure: 'rgba(53,21,15,0.14)',

  statuts: {
    en_attente: { fond: '#FFF1CF', bordure: '#FFCA57', texte: '#8A5410' },
    confirmee: { fond: '#E4F3EA', bordure: '#2E9463', texte: '#1F7A4F' },
    refusee: { fond: '#FBEDED', bordure: '#C25C5C', texte: '#B04A4A' },
    annulee: { fond: '#FFFFFF', bordure: 'rgba(53,21,15,0.22)', texte: '#80665B' },
    expiree: { fond: '#FFFFFF', bordure: 'rgba(53,21,15,0.22)', texte: '#80665B' },
    terminee: { fond: '#FFF4E6', bordure: 'rgba(53,21,15,0.14)', texte: '#80665B' },
  },
  jours: {
    passe: { fond: 'transparent', bordure: 'rgba(53,21,15,0.10)', texte: '#7D6A61' },
    libre: { fond: '#FFFFFF', bordure: 'rgba(53,21,15,0.14)', texte: '#35150F' },
    pris: { fond: '#FFF4E6', bordure: 'transparent', texte: '#B04A4A' },
    choisi: { fond: '#FF6B3D', bordure: '#FF6B3D', texte: '#35150F' },
  },
  verre: 'rgba(255,255,255,0.9)',
  ombre: 'rgba(53,21,15,0.22)',
  voile: 'rgba(53,21,15,0.32)',
  degrade: ['#FF9F43', '#FF6B3D'],
  accent: '#E5532A',
  lien: '#C4431F',
  soleil: '#FFCA57',
  tuiles: ['#FFE5D6', '#FFF1CF', '#FFF4E6'],
};

export const palettes = { dark, light, orange } as const;
export type Scheme = keyof typeof palettes;
