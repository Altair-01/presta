import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import type { TypeMedia } from '@presta/types';
import { supabase } from './supabase';
import { normaliserImage } from './image';
import { t } from './langue';
import { permissionRefusee } from './deconnexion';

const BUCKET = 'messages';
const TAILLE_MAX = 25 * 1024 * 1024;
/** Une URL signée vit une heure : assez pour lire un fil, pas pour circuler. */
const VALIDITE_S = 3600;

/**
 * Formats vidéo acceptés tels quels ; les photos passent toutes en JPEG.
 *
 * La liste couvre ce que produisent les appareils photo d'iPhone et d'Android.
 * Elle s'arrête au format lisible des deux côtés : un WebM ou un MKV, courants
 * sur Android pour les captures d'écran et les fichiers téléchargés, ne
 * s'ouvrent pas nativement sur iPhone. Mieux vaut le dire à l'envoi que de
 * livrer au correspondant une vignette qui ne se lance jamais.
 */
const VIDEOS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/3gpp': '3gp',
  'video/3gpp2': '3g2',
};

/** Android ne renseigne pas toujours le type : on se rabat sur l'extension. */
const TYPES_PAR_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
  '3g2': 'video/3gpp2',
};

/** Choix d'une photo ou d'une vidéo courte dans la galerie. */
export async function choisirPieceJointe(): Promise<ImagePicker.ImagePickerAsset | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionRefusee('photos');
    return null;
  }

  const resultat = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    quality: 0.8,
    videoMaxDuration: 60,
  });
  return resultat.canceled ? null : resultat.assets[0];
}

/** Type et extension d'une vidéo, ou null si le format n'est pas lisible partout. */
function formatVideo(
  asset: ImagePicker.ImagePickerAsset,
): { type: string; extension: string } | null {
  const declare = (asset.mimeType ?? '').toLowerCase();
  if (declare) {
    const extension = VIDEOS[declare];
    return extension ? { type: declare, extension } : null;
  }

  const suffixe = asset.uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  const type = TYPES_PAR_EXTENSION[suffixe];
  return type ? { type, extension: suffixe } : null;
}

/**
 * Envoie le fichier dans le dossier de la conversation, puis publie le
 * message. Le chemin `<conversation_id>/<fichier>` porte l'autorisation : le
 * serveur n'accepte le dépôt que d'un participant de cette conversation.
 */
export async function envoyerPieceJointe(
  asset: ImagePicker.ImagePickerAsset,
  conversationId: string,
  uid: string,
): Promise<string | null> {
  const estVideo = asset.type === 'video' || (asset.mimeType ?? '').startsWith('video/');

  let octets: Uint8Array;
  let type: string;
  let extension: string;

  if (estVideo) {
    const format = formatVideo(asset);
    if (!format) {
      return t('Ce format vidéo ne se lit pas sur tous les téléphones. Envoyez un MP4 ou un MOV.');
    }
    type = format.type;
    extension = format.extension;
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
    return t('Fichier trop lourd : 25 Mo au maximum. Raccourcissez la vidéo.');
  }

  const chemin = `${conversationId}/${Date.now()}.${extension}`;
  const { error: erreurEnvoi } = await supabase.storage
    .from(BUCKET)
    .upload(chemin, octets, { contentType: type, upsert: false });
  if (erreurEnvoi) return t('Envoi impossible. Vérifiez votre connexion, puis réessayez.');

  const media_type: TypeMedia = estVideo ? 'video' : 'image';
  const { error } = await supabase.from('messages').insert({
    conversation_id: conversationId,
    auteur_id: uid,
    contenu: '',
    type: 'media',
    media_chemin: chemin,
    media_type,
  });
  if (error) {
    // Le fichier est déposé mais le message n'est pas parti : on nettoie.
    await supabase.storage.from(BUCKET).remove([chemin]);
    return t('Pièce jointe non envoyée. Réessayez.');
  }
  return null;
}

/**
 * URL signée d'une pièce jointe. Le bucket est privé : sans signature, même
 * l'adresse exacte ne donne rien.
 */
export function useUrlSignee(chemin: string | null, bucket = BUCKET) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let vivant = true;
    if (!chemin) {
      setUrl(null);
      return;
    }
    supabase.storage
      .from(bucket)
      .createSignedUrl(chemin, VALIDITE_S)
      .then(({ data }) => {
        if (vivant) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      vivant = false;
    };
  }, [chemin, bucket]);

  return url;
}

/** « Photo » ou « Vidéo », pour la liste des conversations. */
export function resumeMedia(type: TypeMedia | null): string {
  return type === 'video' ? t('Vidéo') : t('Photo');
}
