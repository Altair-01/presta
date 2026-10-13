import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';
import { normaliserImage } from './image';
import { t } from './langue';

/**
 * Photo de profil et bannière (13/10/2026). Bucket public `profils`, un dossier par personne :
 * le nom du dossier porte l'autorisation (règles du stockage), et la base refuse toute URL qui ne
 * désigne pas un fichier de ce dossier. Jamais de pièce d'identité ici.
 *
 * Remplacer, c'est déposer un nouveau fichier (nom aléatoire, jamais réécrit : pas d'image
 * périmée en cache), l'enregistrer sur le profil, puis seulement retirer l'ancien. Si l'envoi ou
 * l'enregistrement échoue, l'ancienne image reste en place.
 */
const BUCKET = 'profils';
const TAILLE_MAX = 5 * 1024 * 1024;

export type TypePhoto = 'avatar' | 'banniere';

const COLONNE: Record<TypePhoto, 'avatar_url' | 'banniere_url'> = { avatar: 'avatar_url', banniere: 'banniere_url' };
/** Un avatar n'a pas besoin de 2000 px ; une bannière s'étire sur un iPad. */
const COTE: Record<TypePhoto, number> = { avatar: 800, banniere: 2000 };

function cheminDepuisUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marque = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marque);
  return i === -1 ? null : url.slice(i + marque.length);
}

/**
 * Prépare (JPEG, plus grand côté borné, HEIC converti), envoie et enregistre la photo.
 * Renvoie la nouvelle URL, ou le message à afficher. `etape` suit la progression.
 */
export async function remplacerPhoto(
  uid: string,
  type: TypePhoto,
  uri: string,
  ancienne: string | null,
  etape: (e: 'preparation' | 'envoi' | 'enregistrement') => void = () => undefined,
): Promise<{ url: string } | { erreur: string }> {
  etape('preparation');
  const image = await normaliserImage(uri, COTE[type], 0.82).catch(() => null);
  if (!image) return { erreur: t('Cette photo n’a pas pu être lue. Essayez-en une autre.') };
  if (image.octets.byteLength > TAILLE_MAX) return { erreur: t('Photo trop lourde : 5 Mo au maximum.') };

  etape('envoi');
  const chemin = `${uid}/${Crypto.randomUUID().replace(/-/g, '')}.jpg`;
  const { error: eEnvoi } = await supabase.storage.from(BUCKET).upload(chemin, image.octets, {
    contentType: image.type,
    upsert: false,
    cacheControl: '31536000',
  });
  if (eEnvoi) return { erreur: t('Envoi impossible. Vérifiez votre connexion, puis réessayez.') };

  etape('enregistrement');
  const url = supabase.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl;
  const { error: eProfil } = await supabase.from('profils').update(COLONNE[type] === 'avatar_url' ? { avatar_url: url } : { banniere_url: url }).eq('id', uid);
  if (eProfil) {
    // Le profil garde l'ancienne image : le fichier déposé ne sert à rien.
    await supabase.storage.from(BUCKET).remove([chemin]).catch(() => undefined);
    return { erreur: t('Photo non enregistrée. Vérifiez votre connexion, puis réessayez.') };
  }
  const vieux = cheminDepuisUrl(ancienne);
  if (vieux) await supabase.storage.from(BUCKET).remove([vieux]).catch(() => undefined);
  return { url };
}

/** Retire la photo du profil, puis son fichier. */
export async function retirerPhoto(uid: string, type: TypePhoto, ancienne: string | null): Promise<string | null> {
  const { error } = await supabase.from('profils').update(COLONNE[type] === 'avatar_url' ? { avatar_url: null } : { banniere_url: null }).eq('id', uid);
  if (error) return t('Photo non retirée. Vérifiez votre connexion, puis réessayez.');
  const vieux = cheminDepuisUrl(ancienne);
  if (vieux) await supabase.storage.from(BUCKET).remove([vieux]).catch(() => undefined);
  return null;
}
