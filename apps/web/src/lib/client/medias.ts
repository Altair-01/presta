'use client';
import { useEffect, useState } from 'react';
import { supabaseNavigateur } from '../supabase/client';

const TAILLE_MAX = 25 * 1024 * 1024;
const VIDEOS: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

/** URL signée d'un fichier d'un stockage privé, valable une heure. */
export function useUrlSignee(chemin: string | null, bucket = 'messages') {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    if (!chemin) return setUrl(null);
    supabaseNavigateur()
      .storage.from(bucket)
      .createSignedUrl(chemin, 3600)
      .then(({ data }) => vivant && setUrl(data?.signedUrl ?? null));
    return () => {
      vivant = false;
    };
  }, [chemin, bucket]);
  return url;
}

/**
 * Photo ramenée au JPEG, 1600 px de large au plus : le téléphone du
 * correspondant n'a pas à télécharger douze méga-octets pour une facture.
 */
export async function normaliserImage(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 1600 / image.width);
  const toile = document.createElement('canvas');
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext('2d')!.drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error('conversion'))), 'image/jpeg', 0.82));
}

export type ErreurEnvoi = 'format' | 'taille' | 'envoi' | 'message';

/** Dépose la pièce dans le dossier de la conversation, puis publie le message. */
export async function envoyerPieceJointe(fichier: File, conversationId: string, uid: string): Promise<ErreurEnvoi | null> {
  const supabase = supabaseNavigateur();
  const estVideo = fichier.type.startsWith('video/');
  if (estVideo && !VIDEOS[fichier.type]) return 'format';
  const contenu = estVideo ? fichier : await normaliserImage(fichier).catch(() => null);
  if (!contenu) return 'format';
  if (contenu.size > TAILLE_MAX) return 'taille';
  const chemin = `${conversationId}/${Date.now()}.${estVideo ? VIDEOS[fichier.type] : 'jpg'}`;
  const { error: depot } = await supabase.storage
    .from('messages')
    .upload(chemin, contenu, { contentType: estVideo ? fichier.type : 'image/jpeg', upsert: false });
  if (depot) return 'envoi';
  const { error } = await supabase.from('messages').insert({
    conversation_id: conversationId,
    auteur_id: uid,
    contenu: '',
    type: 'media',
    media_chemin: chemin,
    media_type: estVideo ? 'video' : 'image',
  });
  if (error) {
    await supabase.storage.from('messages').remove([chemin]);
    return 'message';
  }
  return null;
}
