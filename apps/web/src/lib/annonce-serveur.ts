import { cache } from 'react';
import type { AnnonceAffichee } from '@presta/schemas';
import { supabaseServeur } from './supabase/serveur';

/**
 * Annonce d'une nouvelle version des textes pour le compte connecté (06/11/2026), ou null. Une
 * lecture ratée ne bloque pas la page : l'annonce reviendra au chargement suivant.
 */
export const annonceServeur = cache(async (): Promise<AnnonceAffichee | null> => {
  try {
    const supabase = await supabaseServeur();
    const { data, error } = await supabase.rpc('mon_annonce_conditions');
    if (error || !data?.length) return null;
    const a = data[0];
    return {
      version: a.version,
      titre_fr: a.titre_fr,
      titre_en: a.titre_en,
      corps_fr: a.corps_fr,
      corps_en: a.corps_en,
      date_effet: a.date_effet,
      delai_jours: a.delai_jours,
    };
  } catch {
    return null;
  }
});
