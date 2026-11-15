'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { Connecte } from '@/components/Connecte';
import { CarteFiche, type FicheListee } from '@/components/CarteFiche';
import { famillesParMetier } from '@/components/PictoFamille';
import { useOutils } from '@/components/Langue';
import { IllustrationVide } from '@/components/IllustrationVide';

type Brut = {
  prestataire: {
    id: string;
    nom_entreprise: string;
    quartier: string | null;
    ville: string | null;
    a_partir_de_fcfa: number | null;
    photos: string[];
    verifie: boolean;
    categories: { label: string } | null;
  } | null;
};

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const [fiches, setFiches] = useState<FicheListee[] | null>(null);
  const [familleDe, setFamilleDe] = useState<Map<string, string>>(new Map());
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    const supabase = supabaseNavigateur();
    setEchec(false);
    (async () => {
      const { data, error } = await supabase
        .from('favoris')
        .select('prestataire:prestataires(id, nom_entreprise, quartier, ville, a_partir_de_fcfa, photos, verifie, categories(label))')
        .eq('profil_id', moi.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return setEchec(true);
      const liste = ((data ?? []) as unknown as Brut[]).map((f) => f.prestataire).filter((p): p is NonNullable<Brut['prestataire']> => !!p && p.verifie);
      const { data: notes } = liste.length
        ? await supabase.from('prestataires_notes').select('*').in('prestataire_id', liste.map((p) => p.id))
        : { data: [] };
      // Le catalogue, pour l'icône de famille d'une carte sans photo ; sans lui, le signe neutre.
      const { data: categories } = await supabase.from('categories').select('id, key, label, parent_id');
      setFamilleDe(famillesParMetier(categories ?? []));
      const parId = new Map((notes ?? []).map((n) => [n.prestataire_id, n]));
      setFiches(
        liste.map((p) => ({
          id: p.id,
          nom_entreprise: p.nom_entreprise,
          quartier: p.quartier,
          ville: p.ville,
          a_partir_de_fcfa: p.a_partir_de_fcfa,
          metier: p.categories?.label ?? '',
          note_moyenne: parId.get(p.id)?.note_moyenne ?? null,
          nb_avis: Number(parId.get(p.id)?.nb_avis ?? 0),
          photo: p.photos[0] ?? null,
        })),
      );
    })();
  }, [moi.id, essai]);

  return (
    <div className="page">
      <h1>{o.t('Mes favoris')}</h1>
      {echec ? (
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      ) : fiches === null ? null : fiches.length === 0 ? (
        <div className="vide">
          <IllustrationVide sujet="favoris" />
          <h2>{o.t('Aucun favori')}</h2>
          <p>{o.t('Touchez le cœur sur la fiche d’un prestataire pour le retrouver ici.')}</p>
          <Link className="bouton vide" href="/recherche">
            {o.t('Rechercher')}
          </Link>
        </div>
      ) : (
        <div className="grille">
          {fiches.map((f) => (
            <CarteFiche key={f.id} p={f} o={o} famille={familleDe.get(f.metier)} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Favoris() {
  return <Connecte>{(moi) => <Liste moi={moi} />}</Connecte>;
}
