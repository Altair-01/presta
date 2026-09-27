import { signalement } from '@presta/schemas';
import { supabase } from './supabase';
import { t } from './langue';

export type CibleSignalement = 'prestataire' | 'avis' | 'message' | 'profil';

export const MOTIFS: { cle: string; libelle: () => string }[] = [
  { cle: 'arnaque', libelle: () => t('Arnaque ou tentative de fraude') },
  { cle: 'harcelement', libelle: () => t('Harcèlement, menaces ou insultes') },
  { cle: 'contenu_inapproprie', libelle: () => t('Contenu inapproprié') },
  { cle: 'faux_profil', libelle: () => t('Faux profil ou usurpation') },
  { cle: 'spam', libelle: () => t('Publicité ou spam') },
  { cle: 'autre', libelle: () => t('Autre') },
];

/**
 * Envoie un signalement à l'équipe. Pour un message, seul ce message lui
 * parvient, jamais la conversation. Renvoie un message d'erreur, ou null.
 */
export async function envoyerSignalement(cible: CibleSignalement, id: string, motif: string, details: string) {
  const saisie = signalement.safeParse({ cible_type: cible, cible_id: id, motif, details: details || undefined });
  if (!saisie.success) return t(saisie.error.issues[0].message);
  const { error } = await supabase.rpc('signaler', { ...saisie.data, details: saisie.data.details || undefined });
  if (!error) return null;
  const connus: Record<string, string> = {
    connexion_requise: t('Connectez-vous pour signaler.'),
    soi_meme: t('Vous ne pouvez pas vous signaler vous-même.'),
    trop_de_signalements: t('Vous avez envoyé beaucoup de signalements aujourd’hui. Réessayez demain.'),
    introuvable: t('Cet élément n’est plus disponible.'),
  };
  return connus[error.hint ?? ''] ?? t('Envoi impossible pour le moment. Réessayez dans un instant.');
}
