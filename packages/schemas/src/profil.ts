import { z } from 'zod';
import { normaliserTelephone } from './index';

/**
 * Profil personnel (13/10/2026) : mêmes bornes qu'en base (`profils`, migration
 * 20261013150000). Le nom complet n'est pas saisi : la base le recompose.
 */
const texteFacultatif = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export const profilPersonnel = z.object({
  prenom: z.string().trim().min(1, 'Indiquez votre prénom').max(60, 'Prénom trop long'),
  nom: z.string().trim().min(1, 'Indiquez votre nom').max(60, 'Nom trop long'),
  nom_affichage: z
    .string()
    .trim()
    .max(40, 'Nom d’affichage trop long')
    .refine((v) => v === '' || v.length >= 2, 'Nom d’affichage trop court')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
  bio: texteFacultatif(500, 'Présentation trop longue (500 caractères au plus)'),
  ville: texteFacultatif(80, 'Ville trop longue'),
  region: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .nullable(),
});
export type ProfilPersonnel = z.infer<typeof profilPersonnel>;

/** Indicatifs proposés au changement de numéro ; le Sénégal d'abord. */
export const INDICATIFS: { code: string; pays: string }[] = [
  { code: '+221', pays: 'Sénégal' },
  { code: '+223', pays: 'Mali' },
  { code: '+224', pays: 'Guinée' },
  { code: '+225', pays: 'Côte d’Ivoire' },
  { code: '+220', pays: 'Gambie' },
  { code: '+222', pays: 'Mauritanie' },
  { code: '+245', pays: 'Guinée-Bissau' },
  { code: '+33', pays: 'France' },
  { code: '+32', pays: 'Belgique' },
  { code: '+34', pays: 'Espagne' },
  { code: '+39', pays: 'Italie' },
  { code: '+44', pays: 'Royaume-Uni' },
  { code: '+1', pays: 'États-Unis, Canada' },
];

/**
 * Numéro saisi avec son indicatif → format international (« +221771234567 »), ou null s'il
 * n'est pas valable. Un 0 initial du numéro national (France, Royaume-Uni…) est retiré.
 */
export function numeroInternational(indicatif: string, national: string): string | null {
  const chiffres = national.replace(/[\s.\-()]/g, '');
  if (chiffres.startsWith('+') || chiffres.startsWith('00')) {
    const n = normaliserTelephone(chiffres);
    return valable(n) ? n : null;
  }
  const n = `${indicatif}${chiffres.replace(/^0/, '')}`;
  return valable(n) ? n : null;
}

function valable(n: string) {
  if (n.startsWith('+221')) return /^\+221(70|71|75|76|77|78)\d{7}$/.test(n);
  return /^\+\d{8,15}$/.test(n);
}

/** Code reçu par SMS : six chiffres. */
export const codeSms = z.string().trim().regex(/^\d{6}$/, 'Le code compte six chiffres');

/**
 * Complétion du profil, en pourcentage, et ce qui manque (libellés français, à traduire à
 * l'affichage). Pour un prestataire, la fiche compte aussi.
 */
export function completionProfil(p: {
  prenom?: string | null;
  nom?: string | null;
  avatar_url?: string | null;
  banniere_url?: string | null;
  bio?: string | null;
  ville?: string | null;
  /** `undefined` : le changement de numéro n'est pas proposé, le critère ne compte pas. */
  telephone_verifie?: boolean;
  prestataire?: { fiche: boolean; verifiee: boolean } | null;
}): { pourcentage: number; manque: string[] } {
  const criteres: [boolean, string][] = [
    [!!p.prenom && !!p.nom, 'Prénom et nom'],
    [!!p.avatar_url, 'Photo de profil'],
    [!!p.banniere_url, 'Bannière'],
    [!!p.bio, 'Présentation'],
    [!!p.ville, 'Ville'],
  ];
  // Sans changement de numéro proposé (aucun fournisseur SMS), le téléphone ne compte pas.
  if (p.telephone_verifie !== undefined) criteres.push([p.telephone_verifie, 'Téléphone vérifié']);
  if (p.prestataire) {
    criteres.push([p.prestataire.fiche, 'Fiche prestataire']);
    criteres.push([p.prestataire.verifiee, 'Vérification de la fiche']);
  }
  const faits = criteres.filter(([ok]) => ok).length;
  return {
    pourcentage: Math.round((faits / criteres.length) * 100),
    manque: criteres.filter(([ok]) => !ok).map(([, libelle]) => libelle),
  };
}
