'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabaseNavigateur } from '@/lib/supabase/client';

/** Ce qui peut arriver à un appel : la page choisit l'état à afficher. */
export type Probleme = 'refuse' | 'introuvable' | 'reseau' | 'erreur';

export type ErreurRpc = { code?: string; hint?: string; message?: string } | null;

/** Classe une erreur de Supabase. `hint` porte le motif métier (raison_requise…). */
export function probleme(erreur: ErreurRpc): Probleme {
  if (!erreur) return 'erreur';
  if (erreur.code === '42501' || erreur.hint === 'permission_refusee') return 'refuse';
  if (erreur.code === 'PT404' || erreur.code === 'P0002' || erreur.hint === 'introuvable') return 'introuvable';
  if (!erreur.code && /fetch|network|réseau/i.test(erreur.message ?? '')) return 'reseau';
  return 'erreur';
}

/** Appelle une fonction `admin_*` de la base (typage lâche : le résultat est du JSON). */
export async function appeler<T>(fonction: string, parametres?: Record<string, unknown>) {
  const client = supabaseNavigateur();
  const rpc = client.rpc.bind(client) as unknown as (
    f: string,
    p?: Record<string, unknown>,
  ) => Promise<{ data: T | null; error: ErreurRpc }>;
  try {
    return await rpc(fonction, parametres);
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : 'network' } };
  }
}

/**
 * Lecture : chargement, données, problème, et `recharger`. Les réponses d'un
 * appel dépassé (filtres changés entre-temps) sont ignorées.
 */
export function useLecture<T>(fonction: string, parametres: Record<string, unknown> | null) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<Probleme | null>(null);
  const [chargement, setChargement] = useState(true);
  const cle = JSON.stringify(parametres);
  const dernier = useRef(0);

  const charger = useCallback(async () => {
    if (parametres === null) return;
    const numero = ++dernier.current;
    setChargement(true);
    const { data, error } = await appeler<T>(fonction, parametres);
    if (numero !== dernier.current) return;
    setChargement(false);
    if (error) {
      setErreur(probleme(error));
      return;
    }
    setErreur(null);
    setDonnees(data);
  }, [fonction, cle]);

  useEffect(() => {
    void charger();
  }, [charger]);

  return { donnees, erreur, chargement, recharger: charger };
}

/** Une page de résultats, telle que les fonctions de liste la renvoient. */
export type Page<L> = { total: number; page: number; taille: number; lignes: L[] };
