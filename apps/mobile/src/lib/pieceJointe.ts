import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import type { TypeMedia } from '@presta/types';
import { supabase } from './supabase';
import { normaliserImage } from './image';

const BUCKET = 'messages';
const TAILLE_MAX = 25 * 1024 * 1024;
/** Une URL signée vit une heure : assez pour lire un fil, pas pour circuler. */
const VALIDITE_S = 3600;

/** Formats vidéo acceptés tels quels ; les photos passent toutes en JPEG. */
const VIDEOS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

/** Choix d'une photo ou d'une vidéo courte dans la galerie. */
export async function choisirPieceJointe(): Promise<ImagePicker.ImagePickerAsset | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const resultat = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    quality: 0.8,
    videoMaxDuration: 60,
  });
  return resultat.canceled ? null : resultat.assets[0];
}

/**
 * Envoie le fichier dans le dossier du fil, puis publie le message. Le chemin
 * `<reservation_id>/<fichier>` porte l'autorisation : le serveur n'accepte le
 * dépôt que d'un participant de cette réservation.
 */
export async function envoyerPieceJointe(
  asset: ImagePicker.ImagePickerAsset,
  reservationId: string,
  uid: string,
): Promise<string | null> {
  const estVideo = asset.type === 'video' || (asset.mimeType ?? '').startsWith('video/');

  let octets: Uint8Array;
  let type: string;
  let extension: string;

  if (estVideo) {
    type = asset.mimeType ?? 'video/mp4';
    const suffixe = VIDEOS[type];
    if (!suffixe) return 'Vidéo acceptée au format MP4 ou MOV.';
    extension = suffixe;
    octets = await new File(asset.uri).bytes();
  } else {
    // Le HEIC de l'iPhone n'est lisible ni par notre stockage ni par tous les
    // appareils : on convertit avant d'envoyer.
    const image = await normaliserImage(asset.uri);
    octets = image.octets;
    type = image.type;
    extension = 'jpg';
  }

  if (octets.byteLength > TAILLE_MAX) {
    return 'Fichier trop lourd : 25 Mo au maximum. Raccourcissez la vidéo.';
  }

  const chemin = `${reservationId}/${Date.now()}.${extension}`;
  const { error: erreurEnvoi } = await supabase.storage
    .from(BUCKET)
    .upload(chemin, octets, { contentType: type, upsert: false });
  if (erreurEnvoi) return 'Envoi impossible. Vérifiez votre connexion, puis réessayez.';

  const media_type: TypeMedia = estVideo ? 'video' : 'image';
  const { error } = await supabase.from('messages').insert({
    reservation_id: reservationId,
    auteur_id: uid,
    contenu: '',
    type: 'media',
    media_chemin: chemin,
    media_type,
  });
  if (error) {
    // Le fichier est déposé mais le message n'est pas parti : on nettoie.
    await supabase.storage.from(BUCKET).remove([chemin]);
    return 'Pièce jointe non envoyée. Réessayez.';
  }
  return null;
}

/**
 * URL signée d'une pièce jointe. Le bucket est privé : sans signature, même
 * l'adresse exacte ne donne rien.
 */
export function useUrlSignee(chemin: string | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let vivant = true;
    if (!chemin) {
      setUrl(null);
      return;
    }
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(chemin, VALIDITE_S)
      .then(({ data }) => {
        if (vivant) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      vivant = false;
    };
  }, [chemin]);

  return url;
}

/** « Photo » ou « Vidéo », pour la liste des conversations. */
export function resumeMedia(type: TypeMedia | null): string {
  return type === 'video' ? 'Vidéo' : 'Photo';
}
