import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { t } from './langue';
import { useSession } from './useSession';
import type { ResultatRecherche } from './recherche';

/** Un prestataire est-il dans mes favoris, et le basculer. */
export function useFavori(prestataireId: string) {
  const { session } = useSession();
  const uid = session?.user.id;
  const [favori, setFavori] = useState(false);
  const [encours, setEncours] = useState(false);

  useEffect(() => {
    if (!uid) {
      setFavori(false);
      return;
    }
    supabase
      .from('favoris')
      .select('prestataire_id')
      .eq('profil_id', uid)
      .eq('prestataire_id', prestataireId)
      .maybeSingle()
      .then(({ data }) => setFavori(!!data));
  }, [uid, prestataireId]);

  const basculer = useCallback(async () => {
    if (!uid || encours) return;
    setEncours(true);
    // L'état change tout de suite ; il revient en arrière si le serveur refuse.
    const avant = favori;
    setFavori(!avant);
    const { error } = avant
      ? await supabase.from('favoris').delete().eq('profil_id', uid).eq('prestataire_id', prestataireId)
      : await supabase.from('favoris').insert({ profil_id: uid, prestataire_id: prestataireId });
    if (error) setFavori(avant);
    setEncours(false);
  }, [uid, prestataireId, favori, encours]);

  return { favori, basculer, connecte: !!uid };
}

type FavoriBrut = {
  prestataire: {
    id: string;
    nom_entreprise: string;
    quartier: string | null;
    ville: string | null;
    a_partir_de_fcfa: number | null;
    photos: string[];
    region: string;
    verifie: boolean;
    categories: { label: string } | null;
  } | null;
};

/**
 * Mes favoris, du plus récent au plus ancien, sous la forme des résultats de
 * recherche pour réutiliser les mêmes cartes. Une fiche qui n'est plus
 * publiée disparaît de la liste sans être retirée des favoris.
 */
export function useMesFavoris() {
  const [echec, setEchec] = useState(false);
  const { session } = useSession();
  const uid = session?.user.id;
  const [favoris, setFavoris] = useState<ResultatRecherche[] | null>(null);

  const charger = useCallback(async () => {
    if (!uid) {
      setFavoris([]);
      return;
    }
    setEchec(false);
    const { data, error } = await supabase
      .from('favoris')
      .select('prestataire:prestataires(id, nom_entreprise, quartier, ville, a_partir_de_fcfa, photos, region, verifie, categories(label))')
      .eq('profil_id', uid)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return setEchec(true);
    const fiches = ((data ?? []) as unknown as FavoriBrut[])
      .map((f) => f.prestataire)
      .filter((p): p is NonNullable<FavoriBrut['prestataire']> => !!p && p.verifie);
    const { data: notes } = fiches.length
      ? await supabase
          .from('prestataires_notes')
          .select('*')
          .in(
            'prestataire_id',
            fiches.map((p) => p.id),
          )
      : { data: [] };
    const parId = new Map((notes ?? []).map((n) => [n.prestataire_id, n]));
    setFavoris(
      fiches.map((p) => ({
        id: p.id,
        nom_entreprise: p.nom_entreprise,
        quartier: p.quartier,
        ville: p.ville,
        a_partir_de_fcfa: p.a_partir_de_fcfa,
        metier: p.categories?.label ? t(p.categories.label) : '',
        note_moyenne: parId.get(p.id)?.note_moyenne ?? null,
        nb_avis: Number(parId.get(p.id)?.nb_avis ?? 0),
        etat_jour: null,
        photo: p.photos[0] ?? null,
        region: p.region,
      })),
    );
  }, [uid]);

  useEffect(() => {
    charger();
  }, [charger]);

  return { favoris, echec, recharger: charger };
}
