'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Verification } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';

type Etat = {
  fiche: { id: string; verifie: boolean } | null | undefined;
  prestations: number | undefined; horaires: boolean | undefined;
  dossier: Verification['statut'] | null | undefined; echec: boolean;
};
const initial: Etat = { fiche: undefined, prestations: undefined, horaires: undefined, dossier: undefined, echec: false };

/** Une lecture ratée n'est ni un zéro, ni une fiche absente. Les réponses périmées sont ignorées. */
export function usePreparationActivite(compte: string) {
  const [lu, setLu] = useState<{ compte: string; valeur: Etat }>({ compte, valeur: initial });
  const requete = useRef(0);
  const charger = useCallback(async () => {
    const numero = ++requete.current;
    const supabase = supabaseNavigateur();
    const actuel = () => numero === requete.current;
    const modifier = (partiel: Partial<Etat>) => {
      if (actuel()) setLu((a) => ({ compte, valeur: { ...(a.compte === compte ? a.valeur : initial), ...partiel } }));
    };
    modifier({ echec: false });
    try {
      const f = await supabase.from('prestataires').select('id, verifie').eq('profil_id', compte).maybeSingle();
      if (!actuel()) return;
      if (f.error) return modifier({ echec: true });
      if (!f.data) return modifier({ fiche: null, prestations: undefined, horaires: undefined, dossier: undefined });
      const [p, h, v] = await Promise.all([
        supabase.from('prestations').select('id', { count: 'exact', head: true }).eq('prestataire_id', f.data.id).eq('actif', true),
        supabase.from('disponibilites_hebdo').select('id', { count: 'exact', head: true }).eq('prestataire_id', f.data.id),
        supabase.from('verifications').select('statut').eq('prestataire_id', f.data.id).maybeSingle(),
      ]);
      if (!actuel()) return;
      setLu((a) => {
        const avant = a.compte === compte && a.valeur.fiche?.id === f.data!.id ? a.valeur : initial;
        return { compte, valeur: {
          fiche: f.data!, prestations: p.error ? avant.prestations : p.count ?? 0,
          horaires: h.error ? avant.horaires : (h.count ?? 0) > 0,
          dossier: v.error ? avant.dossier : (v.data?.statut as Verification['statut'] | undefined) ?? null,
          echec: !!(p.error || h.error || v.error),
        } };
      });
    } catch { modifier({ echec: true }); }
  }, [compte]);
  useEffect(() => {
    void charger();
    const retour = () => { if (document.visibilityState === 'visible') void charger(); };
    document.addEventListener('visibilitychange', retour);
    return () => { requete.current += 1; document.removeEventListener('visibilitychange', retour); };
  }, [charger]);
  return { ...(lu.compte === compte ? lu.valeur : initial), recharger: charger };
}
