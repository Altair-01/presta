/**
 * Palettes Presta Konnect — refonte 2026.
 *
 * Deux palettes conçues séparément : le clair n'est pas une inversion du
 * sombre (ses fonds partent du blanc, et le rose s'y assombrit pour porter un
 * libellé blanc). Rôles sémantiques uniquement : un écran ne référence jamais
 * une teinte, il référence un usage.
 *
 * Règles de la maquette :
 * - un seul élément rose par écran (le CTA ou l'onglet actif, jamais les deux) ;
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
  /** Libellé posé sur le rose : indigo en sombre, blanc en clair. */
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
    'en_attente' | 'confirmee' | 'refusee' | 'annulee' | 'terminee',
    StatutCouleurs
  >;
  jours: Record<'passe' | 'libre' | 'pris' | 'choisi', StatutCouleurs>;
  /** Teinte de fond du verre, avant flou (voir `glass`). */
  verre: string;
  ombre: string;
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
};

export const light: Palette = {
  fond: '#FFFFFF',
  surface: '#F7F4EC',
  surfaceAlt: '#EFEADC',
  surfaceHaute: '#FFFFFF',

  texte: '#0D1133',
  texteSecondaire: '#4A4F7A',
  texteTertiaire: '#6E7398',
  texteDesactive: '#A8ABC2',

  cta: '#C84268',
  ctaPresse: '#A83454',
  surCta: '#FFFFFF',
  laiton: '#C9A04B',
  laitonTexte: '#8A6B1F',
  laitonVoile: 'rgba(201,160,75,0.14)',
  surLaiton: '#0D1133',

  succes: '#1F7A4F',
  avertissement: '#8A6B1F',
  erreur: '#B04A4A',
  info: '#2C5A96',

  separateur: 'rgba(13,17,51,0.10)',
  bordure: 'rgba(13,17,51,0.18)',

  statuts: {
    en_attente: { fond: '#FBF3DC', bordure: '#C9A04B', texte: '#8A6B1F' },
    confirmee: { fond: '#E7F6EE', bordure: '#2E9463', texte: '#1F7A4F' },
    refusee: { fond: '#FBEDED', bordure: '#C25C5C', texte: '#B04A4A' },
    annulee: { fond: '#FFFFFF', bordure: 'rgba(13,17,51,0.22)', texte: '#4A4F7A' },
    terminee: { fond: '#EFEADC', bordure: 'rgba(13,17,51,0.16)', texte: '#4A4F7A' },
  },
  jours: {
    passe: { fond: 'transparent', bordure: 'rgba(13,17,51,0.14)', texte: '#6E7398' },
    libre: { fond: '#FBF3DC', bordure: '#C9A04B', texte: '#0D1133' },
    pris: { fond: 'transparent', bordure: '#C25C5C', texte: '#B04A4A' },
    choisi: { fond: '#C84268', bordure: '#C84268', texte: '#FFFFFF' },
  },
  verre: 'rgba(255,255,255,0.72)',
  ombre: '#0D1133',
};

export const palettes = { dark, light } as const;
export type Scheme = keyof typeof palettes;
