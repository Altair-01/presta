import { useCallback, useEffect, useState } from 'react';
import type { Categorie } from '@presta/types';
import { supabase } from './supabase';

export type Metier = Categorie & { nbPrestataires: number };
export type Famille = Categorie & { metiers: Metier[] };

/**
 * Le catalogue entier tient en quelques dizaines de lignes : on le charge en
 * une requête et on reconstruit l'arborescence côté client, plutôt que de
 * relancer une requête à chaque niveau de navigation.
 */
async function chargerCatalogue(): Promise<Famille[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*, prestataires(count)')
    .order('sort_order');

  if (error) throw error;

  const lignes = data ?? [];
  const nbPrestataires = (ligne: (typeof lignes)[number]) =>
    ligne.prestataires?.[0]?.count ?? 0;

  const familles = lignes
    .filter((ligne) => ligne.parent_id === null)
    .map((ligne) => ({ ...ligne, metiers: [] as Metier[] }));

  const parId = new Map(familles.map((famille) => [famille.id, famille]));

  for (const ligne of lignes) {
    if (ligne.parent_id === null) continue;
    parId.get(ligne.parent_id)?.metiers.push({
      ...ligne,
      nbPrestataires: nbPrestataires(ligne),
    });
  }

  return familles;
}

export function useCatalogue() {
  const [familles, setFamilles] = useState<Famille[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(() => {
    setErreur(null);
    chargerCatalogue()
      .then(setFamilles)
      .catch((e: unknown) => {
        setFamilles(null);
        setErreur(e instanceof Error ? e.message : 'Catalogue indisponible');
      });
  }, []);

  useEffect(recharger, [recharger]);

  return { familles, erreur, chargement: familles === null && erreur === null, recharger };
}

/** Recherche à plat sur les 72 métiers, depuis le premier niveau. */
export function chercherMetiers(familles: Famille[], saisie: string) {
  const terme = saisie.trim().toLowerCase();
  if (terme.length < 2) return null;

  return familles.flatMap((famille) =>
    famille.metiers
      .filter((metier) => metier.label.toLowerCase().includes(terme))
      .map((metier) => ({ metier, famille })),
  );
}
