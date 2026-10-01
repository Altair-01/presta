import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useSession } from './useSession';

/**
 * Bloquer une personne (exigence d'Apple pour les applications où l'on
 * échange) : plus de message, de devis ni de demande entre les deux, dans un
 * sens comme dans l'autre — le serveur s'en charge. Le blocage est privé :
 * seul son auteur le voit, et le lève quand il veut.
 */
export type Blocage = { personne: string; nom: string; bloque_le: string };

/** Ses blocages, avec le nom sous lequel on connaît chaque personne. */
export function useBlocages() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [blocages, setBlocages] = useState<Blocage[] | null>(null);
  const recharger = useCallback(() => {
    if (!uid) return setBlocages([]);
    supabase.rpc('mes_blocages').then(({ data }) => setBlocages((data ?? []) as Blocage[]));
  }, [uid]);
  useEffect(recharger, [recharger]);
  return { blocages, recharger };
}

/** Ai-je bloqué cette personne ? (Qu'elle m'ait bloqué, on ne le dit pas.) */
export function useBloqueParMoi(personne: string | null | undefined) {
  const { session } = useSession();
  const uid = session?.user.id;
  const [bloque, setBloque] = useState(false);

  useEffect(() => {
    if (!uid || !personne) return setBloque(false);
    supabase
      .from('blocages')
      .select('bloque_id')
      .eq('bloqueur_id', uid)
      .eq('bloque_id', personne)
      .maybeSingle()
      .then(({ data }) => setBloque(!!data));
  }, [uid, personne]);

  const changer = useCallback(
    async (bloquer: boolean) => {
      if (!uid || !personne) return false;
      const { error } = bloquer
        ? await supabase.from('blocages').insert({ bloqueur_id: uid, bloque_id: personne })
        : await supabase.from('blocages').delete().eq('bloqueur_id', uid).eq('bloque_id', personne);
      // Déjà bloqué : c'est l'état voulu.
      const reussi = !error || error.code === '23505';
      if (reussi) setBloque(bloquer);
      return reussi;
    },
    [uid, personne],
  );

  return { bloque, changer };
}

export async function debloquer(personne: string, uid: string) {
  const { error } = await supabase.from('blocages').delete().eq('bloqueur_id', uid).eq('bloque_id', personne);
  return !error;
}
