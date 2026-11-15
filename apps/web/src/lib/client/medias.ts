'use client';
import { useEffect, useState } from 'react';
import { supabaseNavigateur } from '../supabase/client';

const TAILLE_MAX = 25 * 1024 * 1024;
const VIDEOS: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
/** Au-delà, on ne gagne rien à l'écran et on paie la bande passante. */
const COTE_MAX = 2000;

export const TYPE_PDF = 'application/pdf';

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

/** Vrai si le fichier stocké est un PDF : l'extension suit toujours le type réel. */
export function estPdf(chemin: string | null | undefined): boolean {
  return !!chemin && chemin.toLowerCase().endsWith('.pdf');
}

/**
 * Photo ramenée au JPEG, entière : seul son plus grand côté est borné
 * (2000 px), une petite image garde sa taille, rien n'est rogné. Le
 * téléphone du correspondant n'a pas à télécharger douze méga-octets pour une
 * facture. Échoue sur un format que le navigateur ne sait pas lire (HEIC
 * hors Safari).
 *
 * `webp` (vignettes des photos de fiche seulement) : la photo sort en WebP, plus légère à qualité égale, si le
 * navigateur sait l'écrire ; sinon en JPEG (Safari rend un PNG quand on lui demande du WebP : on
 * le refuse). Le type réel est celui du résultat (`blob.type`), jamais celui demandé.
 */
export async function normaliserImage(fichier: File, cote = COTE_MAX, qualite = 0.82, webp = false): Promise<Blob> {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  try {
    const echelle = Math.min(1, cote / Math.max(image.width, image.height));
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    toile.getContext('2d')!.drawImage(image, 0, 0, toile.width, toile.height);
    const ecrire = (type: string) =>
      new Promise<Blob>((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error('conversion'))), type, qualite));
    if (webp) {
      const leger = await ecrire('image/webp').catch(() => null);
      if (leger?.type === 'image/webp') return leger;
    }
    return await ecrire('image/jpeg');
  } finally {
    image.close();
  }
}

/**
 * Contrôle d'un PDF avant l'envoi : le type annoncé, la taille, puis l'en-tête
 * du fichier lui-même — un fichier renommé en « .pdf » ne passe pas.
 */
export async function verifierPdf(fichier: File, tailleMax: number): Promise<'taille' | 'pdf' | null> {
  if (fichier.size > tailleMax) return 'taille';
  const entete = new Uint8Array(await fichier.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...entete) === '%PDF-' ? null : 'pdf';
}

export type ErreurEnvoi = 'video' | 'image' | 'pdf' | 'taille' | 'envoi' | 'message' | 'bloque' | 'trop_vite';

/**
 * Dépose la pièce dans le dossier de la conversation, puis publie le message.
 * Photo (convertie en JPEG, entière), vidéo MP4 ou MOV, ou document PDF, dont
 * le nom voyage avec lui.
 */
export async function envoyerPieceJointe(fichier: File, conversationId: string, uid: string): Promise<ErreurEnvoi | null> {
  const supabase = supabaseNavigateur();
  const estDocument = fichier.type === TYPE_PDF;
  const estVideo = fichier.type.startsWith('video/');

  let contenu: Blob;
  let type: string;
  let extension: string;
  if (estDocument) {
    const probleme = await verifierPdf(fichier, TAILLE_MAX);
    if (probleme) return probleme;
    [contenu, type, extension] = [fichier, TYPE_PDF, 'pdf'];
  } else if (estVideo) {
    if (!VIDEOS[fichier.type]) return 'video';
    [contenu, type, extension] = [fichier, fichier.type, VIDEOS[fichier.type]];
  } else {
    const image = await normaliserImage(fichier).catch(() => null);
    if (!image) return 'image';
    [contenu, type, extension] = [image, 'image/jpeg', 'jpg'];
  }
  if (contenu.size > TAILLE_MAX) return 'taille';

  const chemin = `${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error: depot } = await supabase.storage.from('messages').upload(chemin, contenu, { contentType: type, upsert: false });
  if (depot) return 'envoi';
  const { error } = await supabase.from('messages').insert({
    conversation_id: conversationId,
    auteur_id: uid,
    contenu: estDocument ? fichier.name.slice(0, 120) : '',
    type: 'media',
    media_chemin: chemin,
    media_type: estDocument ? 'document' : estVideo ? 'video' : 'image',
  });
  if (error) {
    await supabase.storage.from('messages').remove([chemin]);
    return error.hint === 'bloque' ? 'bloque' : error.hint === 'trop_vite' ? 'trop_vite' : 'message';
  }
  return null;
}
