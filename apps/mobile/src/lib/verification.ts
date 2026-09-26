import { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { PieceVerification, TypePiece, Verification } from '@presta/types';
import { supabase } from './supabase';
import { normaliserImage } from './image';
import { t } from './langue';
import { permissionRefusee } from './deconnexion';

export const BUCKET_VERIFICATION = 'verifications';

/** Ce que l'équipe demande, dans l'ordre où on le demande. */
export const PIECES: { type: TypePiece; titre: string; aide: string; requise: boolean; multiple?: boolean }[] = [
  {
    type: 'identite_recto',
    titre: t('Pièce d’identité, recto'),
    aide: t('Carte d’identité, passeport ou permis, lisible et en entier.'),
    requise: true,
  },
  { type: 'identite_verso', titre: t('Pièce d’identité, verso'), aide: t('Le dos de la même pièce.'), requise: true },
  {
    type: 'selfie',
    titre: t('Photo de vous avec la pièce'),
    aide: t('Votre visage et la pièce d’identité sur la même photo.'),
    requise: true,
  },
  {
    type: 'registre',
    titre: t('NINEA ou registre du commerce'),
    aide: t('Si vous en avez un. Il rassure les clients professionnels.'),
    requise: false,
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
  const [verification, setVerification] = useState<Verification | null | undefined>(undefined);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);

  const charger = useCallback(async () => {
    if (!prestataireId) return;
    const [dossier, liste] = await Promise.all([
      supabase.from('verifications').select('*').eq('prestataire_id', prestataireId).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', prestataireId).order('created_at'),
    ]);
    setVerification((dossier.data as Verification | null) ?? null);
    setPieces((liste.data ?? []) as PieceVerification[]);
  }, [prestataireId]);

  useEffect(() => {
    charger();
  }, [charger]);

  return { verification, pieces, recharger: charger };
}

/** Le dossier est entre les mains du prestataire tant qu'il n'est ni soumis ni validé. */
export function dossierModifiable(v: Verification | null | undefined): boolean {
  return !v || v.statut === 'brouillon' || v.statut === 'refusee';
}

/** Photo prise sur le moment, ou choisie dans la galerie. */
export async function choisirPhoto(source: 'appareil' | 'galerie'): Promise<string | null> {
  if (source === 'appareil') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      permissionRefusee('appareil');
      return null;
    }
    const resultat = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    return resultat.canceled ? null : resultat.assets[0].uri;
  }
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionRefusee('photos');
    return null;
  }
  const resultat = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  return resultat.canceled ? null : resultat.assets[0].uri;
}

/**
 * Dépose une pièce : le fichier d'abord, dans le dossier privé de la fiche,
 * puis la ligne qui le rattache au dossier.
 */
export async function ajouterPiece(prestataireId: string, type: TypePiece, uri: string): Promise<string | null> {
  const image = await normaliserImage(uri);
  const chemin = `${prestataireId}/${type}-${Date.now()}.jpg`;
  const { error: erreurEnvoi } = await supabase.storage
    .from(BUCKET_VERIFICATION)
    .upload(chemin, image.octets, { contentType: image.type, upsert: false });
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

export async function soumettreVerification(): Promise<string | null> {
  const { error } = await supabase.rpc('soumettre_verification');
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

export function useDossiersAExaminer() {
  const [dossiers, setDossiers] = useState<DossierAExaminer[] | null>(null);
  const charger = useCallback(() => {
    supabase
      .rpc('dossiers_a_examiner')
      .then(({ data }) =>
        setDossiers(((data ?? []) as DossierAExaminer[]).map((d) => ({ ...d, categorie: d.categorie ? t(d.categorie) : null }))),
      );
  }, []);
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
  if (!error) return null;
  if (error.hint === 'motif_requis') return t('Expliquez au prestataire ce qu’il doit corriger.');
  if (error.hint === 'rien_a_examiner') return t('Ce dossier a déjà été examiné.');
  return t('Décision non enregistrée. Réessayez.');
}
