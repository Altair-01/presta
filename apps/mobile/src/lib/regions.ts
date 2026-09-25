import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { t } from './langue';

export type Region = { code: string; nom: string };

const CLE = 'presta.region';
/** Valeur stockée pour « tout le pays » : explicite, jamais une chaîne vide. */
const TOUT = 'tout';

/** Les 14 régions, lues en base : c'est de la donnée, pas du code. */
export function useRegions() {
  const [regions, setRegions] = useState<Region[] | null>(null);

  useEffect(() => {
    supabase
      .from('regions')
      .select('code, nom')
      .order('sort_order')
      .then(({ data }) => setRegions(data ?? []));
  }, []);

  return regions;
}

/**
 * Région choisie par l'utilisateur, retenue d'une session à l'autre.
 * `null` = tout le Sénégal. `undefined` tant que le choix n'est pas relu.
 */
export function useRegionChoisie() {
  const [region, setRegion] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((v) => setRegion(v === null ? 'dakar' : v === TOUT ? null : v))
      .catch(() => setRegion('dakar'));
  }, []);

  const choisir = useCallback((code: string | null) => {
    setRegion(code);
    AsyncStorage.setItem(CLE, code ?? TOUT).catch(() => {});
  }, []);

  return { region, choisir };
}

export const nomRegion = (regions: Region[] | null, code: string | null | undefined) =>
  code ? (regions?.find((r) => r.code === code)?.nom ?? code) : t('Tout le Sénégal');
