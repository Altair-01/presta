'use client';
import { supabaseNavigateur } from '../supabase/client';
import { normaliserImage } from './medias';

/**
 * Photo de profil et bannière (13/10/2026), mêmes règles que l'application : bucket public
 * `profils`, un dossier par personne, nom aléatoire jamais réécrit. Remplacer = déposer,
 * enregistrer sur le profil, puis seulement retirer l'ancienne ; un échec garde l'ancienne.
 */
const BUCKET = 'profils';
const TAILLE_MAX = 5 * 1024 * 1024;
/** Fichier choisi, avant conversion : au-delà, on refuse sans le lire. */
const TAILLE_ENTREE_MAX = 30 * 1024 * 1024;

export type TypePhoto = 'avatar' | 'banniere';
const COTE: Record<TypePhoto, number> = { avatar: 800, banniere: 2000 };

export type ErreurPhoto = 'format' | 'taille' | 'lecture' | 'envoi' | 'enregistrement';

function cheminDepuisUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marque = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marque);
  return i === -1 ? null : url.slice(i + marque.length);
}

async function enregistrer(uid: string, type: TypePhoto, url: string | null) {
  const supabase = supabaseNavigateur();
  return type === 'avatar'
    ? supabase.from('profils').update({ avatar_url: url }).eq('id', uid)
    : supabase.from('profils').update({ banniere_url: url }).eq('id', uid);
}

export async function remplacerPhoto(
  uid: string,
  type: TypePhoto,
  fichier: File,
  ancienne: string | null,
  etape: (e: 'preparation' | 'envoi' | 'enregistrement') => void,
): Promise<{ url: string } | { erreur: ErreurPhoto }> {
  if (!fichier.type.startsWith('image/')) return { erreur: 'format' };
  if (fichier.size > TAILLE_ENTREE_MAX) return { erreur: 'taille' };
  etape('preparation');
  // JPEG, plus grand côté borné, rien de rogné ; le HEIC n'est lisible que par Safari.
  const image = await normaliserImage(fichier, COTE[type], 0.82).catch(() => null);
  if (!image) return { erreur: 'lecture' };
  if (image.size > TAILLE_MAX) return { erreur: 'taille' };

  etape('envoi');
  const supabase = supabaseNavigateur();
  const chemin = `${uid}/${crypto.randomUUID().replace(/-/g, '')}.jpg`;
  const { error: eEnvoi } = await supabase.storage
    .from(BUCKET)
    .upload(chemin, image, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (eEnvoi) return { erreur: 'envoi' };

  etape('enregistrement');
  const url = supabase.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl;
  const { error } = await enregistrer(uid, type, url);
  if (error) {
    await supabase.storage.from(BUCKET).remove([chemin]).catch(() => undefined);
    return { erreur: 'enregistrement' };
  }
  const vieux = cheminDepuisUrl(ancienne);
  if (vieux) await supabase.storage.from(BUCKET).remove([vieux]).catch(() => undefined);
  return { url };
}

export async function retirerPhoto(uid: string, type: TypePhoto, ancienne: string | null): Promise<boolean> {
  const { error } = await enregistrer(uid, type, null);
  if (error) return false;
  const vieux = cheminDepuisUrl(ancienne);
  if (vieux) await supabaseNavigateur().storage.from(BUCKET).remove([vieux]).catch(() => undefined);
  return true;
}
