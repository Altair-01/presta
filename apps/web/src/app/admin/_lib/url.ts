'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Filtres gardés dans l'adresse : partage entre collègues, retour arrière,
 * favoris. Changer un filtre ramène à la première page.
 */
export function useFiltres<C extends string>(cles: readonly C[]) {
  const params = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();
  const valeurs = Object.fromEntries(cles.map((c) => [c, params.get(c) ?? ''])) as Record<C, string>;
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);

  const changer = useCallback(
    (modifs: Partial<Record<C | 'page', string | number | null>>) => {
      const suite = new URLSearchParams(params.toString());
      for (const [cle, valeur] of Object.entries(modifs)) {
        if (valeur === null || valeur === '' || valeur === undefined) suite.delete(cle);
        else suite.set(cle, String(valeur));
      }
      if (!('page' in modifs)) suite.delete('page');
      const requete = suite.toString();
      router.replace(requete ? `${chemin}?${requete}` : chemin, { scroll: false });
    },
    [params, router, chemin],
  );

  return { valeurs, page, changer };
}

/** Une valeur de filtre, ou null (paramètre omis côté serveur). */
export const ouNull = (v: string) => (v === '' ? null : v);

/** Saisie gardée dans l'adresse après une courte pause (pas un appel par frappe). */
export function useSaisieDifferee(valeur: string, appliquer: (v: string) => void) {
  const [saisie, setSaisie] = useState(valeur);
  useEffect(() => setSaisie(valeur), [valeur]);
  useEffect(() => {
    if (saisie === valeur) return;
    const minuterie = setTimeout(() => appliquer(saisie), 350);
    return () => clearTimeout(minuterie);
  }, [saisie, valeur, appliquer]);
  return [saisie, setSaisie] as const;
}

