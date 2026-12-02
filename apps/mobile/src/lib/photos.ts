import { supabase } from './supabase';
import { normaliserImage } from './image';
import { t } from './langue';

const BUCKET = 'fiches';
/** Même plafond que le bucket, pour refuser avant l'envoi plutôt qu'après. */
const TAILLE_MAX = 5 * 1024 * 1024;
export const PHOTOS_MAX = 10;

/** Plus grand côté des vignettes : de quoi remplir une carte sur un grand écran (ANO-035). */
const COTE_VIGNETTE = 640;

/** « …/object/public/fiches/<uid>/<fichier> » → « <uid>/<fichier> ». */
export function cheminDepuisUrl(url: string): string | null {
  const marque = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marque);
  return i === -1 ? null : url.slice(i + marque.length);
}

/** « <uid>/<fichier> » → « <uid>/vignettes/<fichier> ». */
function cheminVignette(chemin: string): string | null {
  const [uid, fichier, ...reste] = chemin.split('/');
  return uid && fichier && !reste.length ? `${uid}/vignettes/${fichier}` : null;
}

/**
 * La vignette d'une photo de fiche (même nom, dossier « vignettes ») : pour
 * les cartes, au lieu de l'original de 2000 px. Une photo envoyée par une
 * version antérieure n'en a pas : l'image retombe alors sur l'original (onError).
 */
export function vignette(url: string): string {
  const chemin = cheminDepuisUrl(url);
  const petite = chemin ? cheminVignette(chemin) : null;
  return petite ? url.slice(0, url.length - chemin!.length) + petite : url;
}

/**
 * Envoi dans le dossier de l'utilisateur : c'est le nom du dossier qui porte
 * l'autorisation côté serveur, on ne peut donc écrire que chez soi.
 * Renvoie l'URL publique, ou un message d'erreur lisible.
 */
export async function envoyerPhoto(uri: string, uid: string): Promise<{ url: string } | { erreur: string }> {
  const image = await normaliserImage(uri).catch(() => null);
  if (!image) return { erreur: t('Cette photo n’a pas pu être lue. Essayez-en une autre.') };
  if (image.octets.byteLength > TAILLE_MAX) return { erreur: t('Photo trop lourde : 5 Mo au maximum.') };

  // Deux photos choisies ensemble partent dans la même milliseconde.
  const chemin = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(chemin, image.octets, {
    contentType: image.type,
    upsert: false,
    // Nom unique, jamais réécrit : le téléphone et le CDN peuvent la garder un an.
    cacheControl: '31536000',
  });
  if (error) return { erreur: t('Envoi impossible. Vérifiez votre connexion, puis réessayez.') };

  // La vignette des cartes ; sans elle, les cartes montrent l'original.
  const petite = await normaliserImage(uri, COTE_VIGNETTE, 0.75).catch(() => null);
  if (petite) {
    await supabase.storage
      .from(BUCKET)
      .upload(cheminVignette(chemin)!, petite.octets, { contentType: petite.type, upsert: false, cacheControl: '31536000' })
      .catch(() => undefined);
  }

  return { url: supabase.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl };
}

/** Retire des fichiers du stockage. Silencieux : c'est du ménage. */
export async function supprimerPhotos(urls: string[]): Promise<void> {
  const chemins = urls.map(cheminDepuisUrl).filter((c): c is string => !!c);
  // Une photo envoyée du site (nom en « -w.jpg ») a aussi une vignette WebP : elle part avec.
  const vignettes = chemins.flatMap((c) => {
    const jpeg = cheminVignette(c);
    if (!jpeg) return [];
    return c.endsWith('-w.jpg') ? [jpeg, `${jpeg.slice(0, -'.jpg'.length)}.webp`] : [jpeg];
  });
  if (chemins.length) await supabase.storage.from(BUCKET).remove([...chemins, ...vignettes]);
}
