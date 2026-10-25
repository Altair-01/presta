import { useCallback, useEffect, useState } from 'react';
import type { Categorie } from '@presta/types';
import { supabase } from './supabase';
import { t } from './langue';
import { remonterErreur } from './remontee';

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
    .map((ligne) => ({ ...ligne, label: t(ligne.label), metiers: [] as Metier[] }));

  const parId = new Map(familles.map((famille) => [famille.id, famille]));

  for (const ligne of lignes) {
    if (ligne.parent_id === null) continue;
    parId.get(ligne.parent_id)?.metiers.push({
      ...ligne,
      // Libellés du catalogue dans la langue de l'interface.
      label: t(ligne.label),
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
        // Le message technique (en anglais, « Network request failed »…) part à la Supervision,
        // pas à l'écran.
        remonterErreur(e, 'catalogue');
        setFamilles(null);
        setErreur(t('Catalogue indisponible'));
      });
  }, []);

  useEffect(recharger, [recharger]);

  return { familles, erreur, chargement: familles === null && erreur === null, recharger };
}

/** Minuscules sans accents : « Décorateur » et « decorateur » se valent. */
export const sansAccent = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Recherche à plat sur les 72 métiers, depuis le premier niveau. */
export function chercherMetiers(familles: Famille[], saisie: string) {
  const terme = sansAccent(saisie.trim());
  if (terme.length < 2) return null;

  return familles.flatMap((famille) =>
    famille.metiers
      .filter((metier) => sansAccent(metier.label).includes(terme))
      .map((metier) => ({ metier, famille })),
  );
}
