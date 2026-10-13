import { useCallback, useEffect, useState } from 'react';
import type { PieceVerification, TypePiece, Verification } from '@presta/types';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { normaliserImage } from './image';
import { TYPE_PDF, type DocumentPdf } from './document';
import { t } from './langue';

export const BUCKET_VERIFICATION = 'verifications';
/** Mêmes plafonds que le stockage et la base, pour refuser avant l'envoi. */
export const TAILLE_MAX_PIECE = 10 * 1024 * 1024;
export const PIECES_MAX = 20;

/**
 * Une pièce du dossier, ouverte par l'équipe, comme sur le site : le serveur
 * inscrit d'abord la consultation au journal (`admin_consulter_piece`), puis le
 * lien signé ne vaut qu'une minute, le temps de l'afficher. Null si la pièce
 * est inaccessible.
 */
export async function consulterPiece(piece: PieceVerification): Promise<string | null> {
  const { data: chemin, error } = await supabase.rpc('admin_consulter_piece', { piece: piece.id });
  if (error || !chemin) return null;
  const { data } = await supabase.storage.from(BUCKET_VERIFICATION).createSignedUrl(chemin, 60);
  return data?.signedUrl ?? null;
}

/**
 * Ce que l'équipe demande, dans l'ordre où on le demande. `pdf` : la pièce
 * existe souvent en document scanné ; la photo de soi, elle, se prend. Tout est
 * effacé à la validation du dossier (au plus tard 30 jours après le dépôt).
 */
export const PIECES: { type: TypePiece; titre: string; aide: string; requise: boolean; multiple?: boolean; pdf?: boolean }[] = [
  {
    type: 'identite_recto',
    titre: t('Pièce d’identité, recto'),
    aide: t('Carte d’identité, passeport ou permis, lisible et en entier.'),
    requise: true,
    pdf: true,
  },
  { type: 'identite_verso', titre: t('Pièce d’identité, verso'), aide: t('Le dos de la même pièce.'), requise: true, pdf: true },
  {
    type: 'selfie',
    titre: t('Photo de vous avec la pièce'),
    aide: t('Votre visage et la pièce d’identité sur la même photo.'),
    requise: true,
  },
  {
    type: 'registre',
    titre: t('Justificatif NINEA ou RCCM'),
    aide: t('Si vous en avez un : il permet à l’équipe de vérifier le numéro déclaré plus bas. Photo ou PDF.'),
    requise: false,
    pdf: true,
  },
  {
    type: 'realisation',
    titre: t('Réalisations'),
    aide: t('Quelques photos de votre travail : elles aident l’équipe à valider votre métier.'),
    requise: false,
    multiple: true,
  },
];

export const LIBELLES_STATUT_VERIFICATION: Record<Verification['statut'], string> = {
  brouillon: t('À compléter'),
  soumise: t('En cours d’examen'),
  validee: t('Vérifiée'),
  refusee: t('À corriger'),
};

/** Le dossier du prestataire connecté et ses pièces. */
export function useMaVerification(prestataireId: string | undefined) {
  const [echec, setEchec] = useState(false);
  const [verification, setVerification] = useState<Verification | null | undefined>(undefined);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);

  const charger = useCallback(async () => {
    if (!prestataireId) return;
    setEchec(false);
    const [dossier, liste] = await Promise.all([
      supabase.from('verifications').select('*').eq('prestataire_id', prestataireId).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', prestataireId).order('created_at'),
    ]);
    if (dossier.error || liste.error) return setEchec(true);
    setVerification((dossier.data as Verification | null) ?? null);
    setPieces((liste.data ?? []) as PieceVerification[]);
  }, [prestataireId]);

  useEffect(() => {
    charger();
  }, [charger]);

  return { verification, pieces, echec, recharger: charger };
}

/** Le dossier est entre les mains du prestataire tant qu'il n'est ni soumis ni validé. */
export function dossierModifiable(v: Verification | null | undefined): boolean {
  return !v || v.statut === 'brouillon' || v.statut === 'refusee';
}

/**
 * Dépose une pièce : le fichier d'abord, dans le dossier privé de la fiche,
 * puis la ligne qui le rattache au dossier. Une photo (adresse locale) passe
 * en JPEG, entière ; un PDF part tel quel.
 */
export async function ajouterPiece(
  prestataireId: string,
  type: TypePiece,
  fichier: { uri: string } | DocumentPdf,
): Promise<string | null> {
  let octets: Uint8Array;
  let contentType: string;
  let extension: string;
  if ('octets' in fichier) {
    octets = fichier.octets;
    contentType = TYPE_PDF;
    extension = 'pdf';
  } else {
    const image = await normaliserImage(fichier.uri).catch(() => null);
    if (!image) return t('Cette photo n’a pas pu être lue. Essayez-en une autre.');
    octets = image.octets;
    contentType = image.type;
    extension = 'jpg';
  }
  if (octets.byteLength > TAILLE_MAX_PIECE) return t('Fichier trop lourd : 10 Mo au maximum.');

  const chemin = `${prestataireId}/${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error: erreurEnvoi } = await supabase.storage
    .from(BUCKET_VERIFICATION)
    .upload(chemin, octets, { contentType, upsert: false });
  if (erreurEnvoi) return t('Envoi impossible. Vérifiez votre connexion, puis réessayez.');

  const { error } = await supabase.from('pieces_verification').insert({ prestataire_id: prestataireId, type, chemin });
  if (error) {
    await supabase.storage.from(BUCKET_VERIFICATION).remove([chemin]);
    if (error.hint === 'trop_de_pieces') return t('Dossier complet : retirez une pièce avant d’en ajouter.');
    return t('Pièce non enregistrée. Réessayez.');
  }
  return null;
}

export async function retirerPiece(piece: PieceVerification): Promise<string | null> {
  const { error } = await supabase.from('pieces_verification').delete().eq('id', piece.id);
  if (error) return t('Pièce non retirée. Réessayez.');
  await supabase.storage.from(BUCKET_VERIFICATION).remove([piece.chemin]);
  return null;
}

/** Nature de la pièce d'identité déposée, choisie par le prestataire et confirmée par l'équipe. */
export const NATURES_PIECE: { valeur: string; libelle: string }[] = [
  { valeur: 'cni', libelle: t('Carte d’identité') },
  { valeur: 'carte_cedeao', libelle: t('Carte CEDEAO') },
  { valeur: 'passeport', libelle: t('Passeport') },
  { valeur: 'permis', libelle: t('Permis de conduire') },
  { valeur: 'autre', libelle: t('Autre') },
];

export async function soumettreVerification(piece: string): Promise<string | null> {
  const { error } = await supabase.rpc('soumettre_verification', { piece });
  if (!error) return null;
  if (error.hint === 'pieces_manquantes') return t('Il manque une pièce obligatoire.');
  if (error.hint === 'deja_soumis') return t('Votre dossier est déjà entre les mains de l’équipe.');
  return t('Dossier non envoyé. Vérifiez votre connexion, puis réessayez.');
}

// ---------------------------------------------------------------------------
// Examen, côté équipe.
// ---------------------------------------------------------------------------

export type DossierAExaminer = {
  prestataire_id: string;
  nom_entreprise: string;
  categorie: string | null;
  ville: string | null;
  soumise_le: string;
  nb_pieces: number;
};

/** L'équipe, reconnue comme sur le site : membre et permissions (`admin_moi`). */
export type MonEquipe = {
  role: string;
  role_libelle: string;
  /** Second facteur (ANO-010) : sans « valide », aucune permission n'est donnée. */
  second_facteur?: 'a_configurer' | 'a_verifier' | 'valide';
  permissions: string[];
};

/**
 * La personne connectée est-elle de l'équipe, et avec quelles permissions ?
 * L'équipe est `admin_membres` depuis le 01/10/2026, plus `profils.role` :
 * l'appli s'y tenait encore, et un membre sans ce rôle ne voyait rien.
 */
export function useMonEquipe() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [equipe, setEquipe] = useState<MonEquipe | null>(null);
  const charger = useCallback(() => {
    if (!uid) return setEquipe(null);
    supabase.rpc('admin_moi').then(({ data }) => setEquipe((data as MonEquipe | null) ?? null));
  }, [uid]);
  useEffect(charger, [charger]);
  const peut = useCallback((permission: string) => !!equipe?.permissions.includes(permission), [equipe]);
  return { equipe, peut, recharger: charger };
}

/** Les dossiers soumis ; `actif` à faux, rien n'est demandé (hors de l'équipe). */
export function useDossiersAExaminer(actif = true) {
  const [dossiers, setDossiers] = useState<DossierAExaminer[] | null>(null);
  const charger = useCallback(() => {
    if (!actif) return;
    supabase
      .rpc('dossiers_a_examiner')
      .then(({ data }) =>
        setDossiers(((data ?? []) as DossierAExaminer[]).map((d) => ({ ...d, categorie: d.categorie ? t(d.categorie) : null }))),
      );
  }, [actif]);
  useEffect(charger, [charger]);
  return { dossiers, recharger: charger };
}

export async function examinerVerification(
  prestataireId: string,
  valider: boolean,
  motif?: string,
): Promise<string | null> {
  const { error } = await supabase.rpc('examiner_verification', {
    prestataire: prestataireId,
    valider,
    motif: motif?.trim() || undefined,
  });
  if (!error) {
    // Les pièces d'identité viennent d'être retirées par la base : leurs fichiers partent du stockage.
    await supabase.functions.invoke('admin-actions', { body: { action: 'purger_fichiers' } }).catch(() => null);
    return null;
  }
  if (error.hint === 'motif_requis') return t('Expliquez au prestataire ce qu’il doit corriger.');
  if (error.hint === 'rien_a_examiner') return t('Ce dossier a déjà été examiné.');
  return t('Décision non enregistrée. Réessayez.');
}

/** Ce que le prestataire voit de son NINEA / RCCM : déclarés ou non, vérifiés ou non — jamais les numéros. */
export interface EtatEntreprise {
  ninea_declare: boolean;
  rccm_declare: boolean;
  verifie: boolean;
}

export function useMonEntreprise() {
  const [etat, setEtat] = useState<EtatEntreprise | null>(null);
  const lire = useCallback(async () => {
    const { data } = await supabase.rpc('mon_entreprise');
    setEtat((data as unknown as EtatEntreprise | null) ?? null);
  }, []);
  useEffect(() => {
    lire();
  }, [lire]);
  return { etat, recharger: lire };
}

/** Déclarer NINEA et / ou RCCM. Null si c'est enregistré, sinon le message à afficher. */
export async function declarerEntreprise(ninea: string, rccm: string): Promise<string | null> {
  const { error } = await supabase.rpc('declarer_entreprise', { ninea: ninea.trim(), rccm: rccm.trim() });
  if (!error) return null;
  if (error.hint === 'ninea_invalide') return t('NINEA invalide : 7 à 9 chiffres, éventuellement suivis du code à 3 caractères.');
  if (error.hint === 'rccm_invalide') return t('RCCM invalide : par exemple SN-DKR-2020-A-12345.');
  return t('Enregistrement impossible. Réessayez.');
}
