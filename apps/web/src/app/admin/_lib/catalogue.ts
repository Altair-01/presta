'use client';
import { useEffect, useState } from 'react';
import { supabaseNavigateur } from '@/lib/supabase/client';

export type Famille = { id: string; label: string };

/** Familles de métiers (catalogue public), pour les filtres. */
export function useFamilles(): Famille[] {
  const [familles, setFamilles] = useState<Famille[]>([]);
  useEffect(() => {
    supabaseNavigateur()
      .from('categories')
      .select('id, label')
      .is('parent_id', null)
      .order('sort_order')
      .then(({ data }) => setFamilles((data ?? []) as Famille[]));
  }, []);
  return familles;
}

export type Region = { code: string; nom: string };

export function useRegions(): Region[] {
  const [regions, setRegions] = useState<Region[]>([]);
  useEffect(() => {
    supabaseNavigateur()
      .from('regions')
      .select('code, nom')
      .order('sort_order')
      .then(({ data }) => setRegions((data ?? []) as Region[]));
  }, []);
  return regions;
}
