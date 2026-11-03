import { useCallback, useEffect, useRef, useState } from 'react';
import { termeDeRecherche } from '@presta/i18n';
import { supabase } from './supabase';
import { langue, t } from './langue';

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
  /** Horaires publiés ce jour-là (27/10/2026) ; absent d'un serveur plus ancien. */
  horaires_publies?: boolean | null;
  /** Première photo de la fiche, s'il y en a une. */
  photo: string | null;
  region: string;
};

/** Filtres facultatifs, appliqués par-dessus les critères de recherche. */
export type Filtres = {
  budget_max?: number;
  note_min?: number;
  /** Ne garder que les prestataires libres à la date demandée. */
  dispo_seulement?: boolean;
  /** Ne garder que ceux qui interviennent en urgence. */
  urgence?: boolean;
};

export type Criteres = Filtres & {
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
export function useRecherche(
  { terme, zone, region, jour, budget_max, note_min, dispo_seulement, urgence }: Criteres,
  limite = 20,
) {
  const [resultats, setResultats] = useState<ResultatRecherche[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const requete = useRef(0);

  const charger = useCallback((conserver: boolean) => {
    const numero = ++requete.current;
    setErreur(false);
    if (!conserver) setResultats(null);
    supabase
      .rpc('rechercher_prestataires', {
        terme: terme?.trim() ? termeDeRecherche(langue(), terme.trim()) : undefined,
        zone: zone?.trim() || undefined,
        region: region ?? undefined,
        jour: jour ?? undefined,
        budget_max,
        note_min,
        dispo_seulement: dispo_seulement || undefined,
        urgence: urgence || undefined,
        limite,
      })
      .then(({ data, error }) => {
        if (numero !== requete.current) return;
        if (error) setErreur(true);
        else setResultats(((data ?? []) as ResultatRecherche[]).map((r) => ({ ...r, metier: t(r.metier) })));
      });
  }, [terme, zone, region, jour, budget_max, note_min, dispo_seulement, urgence, limite]);

  const recharger = useCallback(() => charger(false), [charger]);
  // Retour dans l’onglet : garder la dernière liste pendant sa mise à jour.
  const rafraichir = useCallback(() => charger(true), [charger]);
  useEffect(() => {
    recharger();
    return () => { requete.current += 1; };
  }, [recharger]);
  return { resultats, erreur, recharger, rafraichir };
}

/**
 * « Disponibles seulement » n'a rien trouvé (D1, 27/10/2026 : disponibilité établie) : combien de
 * prestataires restent « à confirmer » ce jour-là, pour proposer de les montrer. Une requête,
 * seulement quand `actif`.
 */
export function useNombreAConfirmer(criteres: Criteres, actif: boolean) {
  const [nombre, setNombre] = useState(0);
  const { terme, zone, region, jour, budget_max, note_min, urgence } = criteres;
  useEffect(() => {
    if (!actif || !jour) return setNombre(0);
    let vivant = true;
    supabase
      .rpc('rechercher_prestataires', {
        terme: terme?.trim() ? termeDeRecherche(langue(), terme.trim()) : undefined,
        zone: zone?.trim() || undefined,
        region: region ?? undefined,
        jour,
        budget_max,
        note_min,
        urgence: urgence || undefined,
        limite: 50,
      })
      .then(({ data }) => {
        if (vivant) setNombre(((data ?? []) as ResultatRecherche[]).filter((r) => r.etat_jour === 'libre').length);
      });
    return () => {
      vivant = false;
    };
  }, [actif, terme, zone, region, jour, budget_max, note_min, urgence]);
  return nombre;
}
