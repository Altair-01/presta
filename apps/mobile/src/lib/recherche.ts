import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type EtatJour = 'libre' | 'pris' | 'ferme' | 'passe';

export type ResultatRecherche = {
  id: string;
  nom_entreprise: string;
  quartier: string | null;
  ville: string | null;
  a_partir_de_fcfa: number | null;
  metier: string;
  note_moyenne: number | null;
  nb_avis: number;
  /** null quand la recherche ne porte sur aucun jour. */
  etat_jour: EtatJour | null;
  /** Première photo de la fiche, s'il y en a une. */
  photo: string | null;
  region: string;
};

export type Criteres = {
  terme?: string;
  zone?: string;
  /** null = tout le Sénégal. */
  region?: string | null;
  jour?: string | null;
};

/**
 * Recherche quoi / où / quand, côté serveur (rechercher_prestataires) : seuls
 * les prestataires vérifiés, disponibles ce jour-là en tête, puis les mieux
 * notés. Sans critère : les prestataires populaires.
 */
export function useRecherche({ terme, zone, region, jour }: Criteres, limite = 20) {
  const [resultats, setResultats] = useState<ResultatRecherche[] | null>(null);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(() => {
    setErreur(false);
    setResultats(null);
    supabase
      .rpc('rechercher_prestataires', {
        terme: terme?.trim() || undefined,
        zone: zone?.trim() || undefined,
        region: region ?? undefined,
        jour: jour ?? undefined,
        limite,
      })
      .then(({ data, error }) => {
        if (error) setErreur(true);
        else setResultats((data ?? []) as ResultatRecherche[]);
      });
  }, [terme, zone, region, jour, limite]);

  useEffect(charger, [charger]);
  return { resultats, erreur, recharger: charger };
}
