import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { supabase } from './supabase';

const BUCKET = 'fiches';
/** Même plafond que le bucket, pour refuser avant l'envoi plutôt qu'après. */
const TAILLE_MAX = 5 * 1024 * 1024;
export const PHOTOS_MAX = 10;

export type Photo = { url: string; chemin: string };

/** « …/object/public/fiches/<uid>/<fichier> » → « <uid>/<fichier> ». */
export function cheminDepuisUrl(url: string): string | null {
  const marque = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marque);
  return i === -1 ? null : url.slice(i + marque.length);
}

/**
 * Choix d'une image dans la galerie. Renvoie `null` si la personne annule ou
 * refuse l'accès — ce n'est pas une erreur, on ne dérange pas avec un message.
 */
export async function choisirPhoto(): Promise<ImagePicker.ImagePickerAsset | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const resultat = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.8,
  });
  return resultat.canceled ? null : resultat.assets[0];
}

/**
 * Envoi dans le dossier de l'utilisateur : c'est le nom du dossier qui porte
 * l'autorisation côté serveur, on ne peut donc écrire que chez soi.
 * Renvoie l'URL publique, ou un message d'erreur lisible.
 */
export async function envoyerPhoto(
  asset: ImagePicker.ImagePickerAsset,
  uid: string,
): Promise<{ photo?: Photo; erreur?: string }> {
  const type = asset.mimeType ?? 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
    return { erreur: 'Format accepté : JPEG, PNG ou WebP.' };
  }

  const fichier = new File(asset.uri);
  const octets = await fichier.bytes();
  if (octets.byteLength > TAILLE_MAX) {
    return { erreur: 'Photo trop lourde : 5 Mo au maximum.' };
  }

  const extension = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  const chemin = `${uid}/${Date.now()}.${extension}`;

  const { error } = await supabase.storage.from(BUCKET).upload(chemin, octets, {
    contentType: type,
    upsert: false,
  });
  if (error) return { erreur: 'Envoi impossible. Vérifiez votre connexion, puis réessayez.' };

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(chemin);
  return { photo: { url: data.publicUrl, chemin } };
}

/** Retire le fichier du stockage. Silencieux : la fiche a déjà été mise à jour. */
export async function supprimerPhoto(url: string): Promise<void> {
  const chemin = cheminDepuisUrl(url);
  if (!chemin) return;
  await supabase.storage.from(BUCKET).remove([chemin]);
}
