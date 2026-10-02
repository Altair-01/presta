import { nouveauLitige, reponseLitige } from '@presta/schemas';
import { supabase } from './supabase';
import { normaliserImage } from './image';
import { TYPE_PDF, type DocumentPdf } from './document';
import { t } from './langue';

export const BUCKET_LITIGES = 'litiges';
/** Même plafond que le stockage : on refuse avant l'envoi plutôt qu'après. */
export const TAILLE_MAX_PREUVE = 10 * 1024 * 1024;

/** Une preuve jointe à un message : photo (adresse locale) ou PDF. */
export type PreuveLitige = { uri: string } | DocumentPdf;

export { MOTIFS_LITIGE } from '@presta/schemas';

export function libelleMotifLitige(motif: string): string {
  return (
    {
      prestation_non_realisee: t('Prestation non réalisée'),
      qualite: t('Qualité insuffisante'),
      retard: t('Retard important'),
      annulation: t('Annulation abusive'),
      paiement: t('Problème de paiement'),
      comportement: t('Comportement inapproprié'),
      autre: t('Autre'),
    }[motif] ?? motif
  );
}

export function libelleStatutLitige(statut: string): string {
  return (
    {
      ouvert: t('Ouvert'),
      en_examen: t('En examen'),
      attente_infos: t('Informations demandées'),
      resolu: t('Résolu'),
      rejete: t('Rejeté'),
      clos: t('Clos'),
    }[statut] ?? statut
  );
}

export type LitigeListe = { id: string; cree_le: string; statut: string; motif: string; date: string; prestataire: string; ouvert_par_moi: boolean };
export type LitigeDetail = {
  litige: { id: string; statut: string; motif: string; description: string; decision: string | null; remboursement_propose_fcfa: number | null };
  reservation: { date: string; prestation: string | null; prestataire: string };
  messages: { id: string; le: string; role: string; de_moi: boolean; contenu: string; piece: string | null }[];
};

/** `null` : chargement raté (on ne fait pas croire qu'il n'y a aucun litige). */
export async function mesLitiges(): Promise<LitigeListe[] | null> {
  const { data, error } = await supabase.rpc('mes_litiges');
  return error ? null : ((data ?? []) as LitigeListe[]);
}

export async function chargerLitige(id: string): Promise<LitigeDetail | null> {
  const { data, error } = await supabase.rpc('mon_litige', { litige: id });
  return error ? null : (data as LitigeDetail);
}

/** Ouvre un litige ; renvoie son identifiant, ou un message d'erreur. */
export async function ouvrirLitige(reservation: string, motif: string, description: string): Promise<{ id: string } | { erreur: string }> {
  const saisie = nouveauLitige.safeParse({ reservation, motif, description });
  if (!saisie.success) return { erreur: t(saisie.error.issues[0].message) };
  const { data, error } = await supabase.rpc('ouvrir_litige', saisie.data);
  if (!error && data) return { id: data as string };
  const connus: Record<string, string> = {
    deja_ouvert: t('Un litige est déjà ouvert sur cette réservation.'),
    delai_depasse: t('Le délai pour ouvrir un litige sur cette réservation est dépassé.'),
    reservation_non_eligible: t('Cette réservation ne peut pas faire l’objet d’un litige.'),
    description_requise: t('Décrivez le problème en quelques phrases (10 caractères au moins).'),
    introuvable: t('Réservation introuvable.'),
  };
  return { erreur: connus[error?.hint ?? ''] ?? t('Envoi impossible pour le moment. Réessayez dans un instant.') };
}

/**
 * Répond dans le litige, avec une preuve si besoin : déposée d'abord dans le
 * dossier du litige (seules les parties et l'équipe la lisent), puis citée
 * par le message.
 */
export async function repondreLitige(id: string, contenu: string, preuve?: PreuveLitige | null): Promise<string | null> {
  const saisie = reponseLitige.safeParse({ litige: id, contenu });
  if (!saisie.success) return t(saisie.error.issues[0].message);

  let piece: string | undefined;
  if (preuve) {
    const fichier =
      'octets' in preuve
        ? { octets: preuve.octets, type: TYPE_PDF, extension: 'pdf' }
        : await normaliserImage(preuve.uri)
            .then((image) => ({ ...image, extension: 'jpg' }))
            .catch(() => null);
    if (!fichier) return t('Cette photo n’a pas pu être lue. Essayez-en une autre.');
    if (fichier.octets.byteLength > TAILLE_MAX_PREUVE) return t('Fichier trop lourd : 10 Mo au maximum.');
    piece = `${id}/${Date.now()}.${fichier.extension}`;
    const { error } = await supabase.storage
      .from(BUCKET_LITIGES)
      .upload(piece, fichier.octets, { contentType: fichier.type, upsert: false });
    if (error) return t('Pièce jointe non envoyée. Vérifiez votre connexion, puis réessayez.');
  }

  const { error } = await supabase.rpc('repondre_litige', { ...saisie.data, piece });
  if (!error) return null;
  // Réponse refusée : la pièce déposée ne reste pas en ligne sans message.
  if (piece) await supabase.storage.from(BUCKET_LITIGES).remove([piece]);
  return error.hint === 'litige_clos' ? t('Ce litige est clos.') : t('Envoi impossible pour le moment. Réessayez dans un instant.');
}
