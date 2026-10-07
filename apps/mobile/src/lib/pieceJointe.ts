import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import type { TypeMedia } from '@presta/types';
import { supabase } from './supabase';
import { choisirImages, demanderChoix, normaliserImage } from './image';
import { choisirPdf, TYPE_PDF, type DocumentPdf } from './document';
import { t } from './langue';
import { permissionRefusee } from './deconnexion';

const BUCKET = 'messages';
const TAILLE_MAX = 25 * 1024 * 1024;
/** Photos et vidéos choisies d'un coup dans la galerie : un message chacune. */
const MEDIAS_MAX = 5;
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

/** Ce que la personne a choisi de joindre, avant l'envoi. */
export type PieceChoisie =
  | { nature: 'galerie'; asset: ImagePicker.ImagePickerAsset }
  | { nature: 'photo'; uri: string }
  | { nature: 'document'; document: DocumentPdf };

/**
 * Photos ou vidéos de la galerie (plusieurs à la fois), photo prise sur le
 * moment, ou document PDF. Liste vide si la personne renonce ; message
 * d'erreur si le document ne convient pas.
 */
export async function choisirPiecesJointes(): Promise<PieceChoisie[] | { erreur: string }> {
  const source = await demanderChoix(t('Joindre'), [
    { valeur: 'galerie', libelle: t('Photo ou vidéo') },
    { valeur: 'appareil', libelle: t('Prendre une photo') },
    { valeur: 'document', libelle: t('Document PDF') },
  ]);

  if (source === 'appareil') {
    const [uri] = await choisirImages('appareil');
    return uri ? [{ nature: 'photo', uri }] : [];
  }

  if (source === 'document') {
    const choisi = await choisirPdf(TAILLE_MAX);
    if (!choisi) return [];
    return 'erreur' in choisi ? choisi : [{ nature: 'document', document: choisi }];
  }

  if (source !== 'galerie') return [];
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionRefusee('photos');
    return [];
  }
  const resultat = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    quality: 1,
    videoMaxDuration: 60,
    allowsMultipleSelection: true,
    selectionLimit: MEDIAS_MAX,
    orderedSelection: true,
  });
  if (resultat.canceled) return [];
  return resultat.assets.slice(0, MEDIAS_MAX).map((asset) => ({ nature: 'galerie' as const, asset }));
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

/** Le fichier prêt à déposer : contenu, type, extension, nature et légende. */
async function preparer(
  piece: PieceChoisie,
): Promise<{ octets: Uint8Array; type: string; extension: string; media_type: TypeMedia; contenu: string } | string> {
  if (piece.nature === 'document') {
    const { octets, nom } = piece.document;
    // Le nom du fichier voyage avec lui : c'est ce que l'autre partie lira.
    return { octets, type: TYPE_PDF, extension: 'pdf', media_type: 'document', contenu: nom };
  }

  const asset = piece.nature === 'galerie' ? piece.asset : null;
  const estVideo = !!asset && (asset.type === 'video' || (asset.mimeType ?? '').startsWith('video/'));
  if (asset && estVideo) {
    const format = formatVideo(asset);
    if (!format) return t('Ce format vidéo ne se lit pas sur tous les téléphones. Envoyez un MP4 ou un MOV.');
    const octets = await new File(asset.uri).bytes();
    return { octets, type: format.type, extension: format.extension, media_type: 'video', contenu: '' };
  }

  // Le HEIC de l'iPhone n'est lisible ni par notre stockage ni par tous les
  // appareils : on convertit avant d'envoyer, sans rien rogner.
  const image = await normaliserImage(asset ? asset.uri : (piece as { uri: string }).uri).catch(() => null);
  if (!image) return t('Cette photo n’a pas pu être lue. Essayez-en une autre.');
  return { octets: image.octets, type: image.type, extension: 'jpg', media_type: 'image', contenu: '' };
}

/**
 * Envoie le fichier dans le dossier de la conversation, puis publie le
 * message. Le chemin `<conversation_id>/<fichier>` porte l'autorisation : le
 * serveur n'accepte le dépôt que d'un participant de cette conversation.
 */
export async function envoyerPieceJointe(piece: PieceChoisie, conversationId: string, uid: string): Promise<string | null> {
  const pret = await preparer(piece);
  if (typeof pret === 'string') return pret;
  const { octets, type, extension, media_type, contenu } = pret;

  if (octets.byteLength > TAILLE_MAX) {
    return media_type === 'video'
      ? t('Fichier trop lourd : 25 Mo au maximum. Raccourcissez la vidéo.')
      : t('Fichier trop lourd : 25 Mo au maximum.');
  }

  const chemin = `${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error: erreurEnvoi } = await supabase.storage
    .from(BUCKET)
    .upload(chemin, octets, { contentType: type, upsert: false });
  if (erreurEnvoi) return t('Envoi impossible. Vérifiez votre connexion, puis réessayez.');

  const { error } = await supabase.from('messages').insert({
    conversation_id: conversationId,
    auteur_id: uid,
    contenu,
    type: 'media',
    media_chemin: chemin,
    media_type,
  });
  if (error) {
    // Le fichier est déposé mais le message n'est pas parti : on nettoie.
    await supabase.storage.from(BUCKET).remove([chemin]);
    return error.hint === 'bloque'
      ? t('Vous ne pouvez plus écrire dans cette conversation.')
      : error.hint === 'trop_vite'
        ? t('Vous envoyez beaucoup de messages à la suite. Patientez une minute, puis réessayez.')
        : t('Pièce jointe non envoyée. Réessayez.');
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

/** « Photo », « Vidéo » ou « Document », pour la liste des conversations. */
export function resumeMedia(type: TypeMedia | null): string {
  if (type === 'video') return t('Vidéo');
  if (type === 'document') return t('Document');
  return t('Photo');
}
