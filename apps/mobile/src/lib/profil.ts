import { useCallback, useEffect, useState } from 'react';
import type { Profil } from '@presta/types';
import { nomComplet } from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { t } from './langue';

export function useProfil() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [profil, setProfil] = useState<Profil | null>(null);

  const recharger = useCallback(() => {
    if (!uid) {
      setProfil(null);
      return;
    }
    supabase
      .from('profils')
      .select('*')
      .eq('id', uid)
      .single()
      .then(({ data }) => setProfil(data as Profil | null));
  }, [uid]);

  useEffect(recharger, [recharger]);

  return { session, profil, uid, recharger };
}

/**
 * Change le nom affiché aux autres (conversations, avis, demandes). Seul le
 * nom se modifie ainsi : le rôle et le statut du compte restent à l'équipe.
 * Renvoie un message d'erreur lisible, ou null.
 */
export async function changerNom(uid: string, saisi: string): Promise<string | null> {
  const nom = nomComplet.safeParse(saisi);
  if (!nom.success) return t(nom.error.issues[0].message);
  const { error } = await supabase.from('profils').update({ nom_complet: nom.data }).eq('id', uid);
  return error ? t('Nom non enregistré. Vérifiez votre connexion, puis réessayez.') : null;
}
