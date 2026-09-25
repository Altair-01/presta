import { useCallback, useEffect, useState } from 'react';
import type {
  FormeTemps,
  GabaritMetier,
  Mecanique,
  Prestation,
  PrestationAvecOptions,
  ReglePrix,
} from '@presta/types';
import { supabase } from './supabase';
import { fcfa } from './format';

/**
 * Prestations d'un prestataire, options comprises, dans l'ordre choisi par lui.
 * Le client ne reçoit que les prestations et options actives — la base s'en
 * charge ; le prestataire, lui, voit aussi ce qu'il a mis de côté.
 */
export function usePrestations(prestataireId: string | null | undefined) {
  const [prestations, setPrestations] = useState<PrestationAvecOptions[] | undefined>(undefined);

  const charger = useCallback(() => {
    if (!prestataireId) {
      setPrestations([]);
      return;
    }
    supabase
      .from('prestations')
      .select('*, prestation_options(*)')
      .eq('prestataire_id', prestataireId)
      .order('ordre')
      .order('created_at')
      .then(({ data }) => {
        const liste = ((data ?? []) as unknown as PrestationAvecOptions[]).map((p) => ({
          ...p,
          prestation_options: [...p.prestation_options].sort((a, b) => a.ordre - b.ordre),
        }));
        setPrestations(liste);
      });
  }, [prestataireId]);

  useEffect(charger, [charger]);
  return { prestations, recharger: charger };
}

/** Le prix tel que le client doit le lire, selon la règle de la prestation. */
export function prixAffiche(p: Pick<Prestation, 'regle_prix' | 'prix_fcfa' | 'prix_max_fcfa' | 'unite'>): string {
  switch (p.regle_prix) {
    case 'fixe':
      return p.prix_fcfa !== null ? fcfa(p.prix_fcfa) : 'Prix à préciser';
    case 'unite':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / ${p.unite ?? 'unité'}` : 'Prix à préciser';
    case 'heure':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / h` : 'Prix à préciser';
    case 'fourchette':
      return p.prix_fcfa !== null && p.prix_max_fcfa !== null
        ? `${fcfa(p.prix_fcfa)} à ${fcfa(p.prix_max_fcfa)}`
        : 'Prix à préciser';
    case 'devis':
      // « Sur devis » tout court laisse le client sans repère ; un plancher en donne un.
      return p.prix_fcfa !== null ? `Sur devis · dès ${fcfa(p.prix_fcfa)}` : 'Sur devis';
  }
}

/** « 1 h 30 », « 45 min ». */
export function dureeAffichee(minutes: number | null): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Ce qu'on fait d'une prestation, dit du côté du client. */
export const ACTION_PAR_MECANIQUE: Record<Mecanique, string> = {
  instantanee: 'Réserver',
  demande: 'Demander une date',
  devis: 'Demander un devis',
};

/**
 * L'action principale de la fiche. Une fiche qui ne fait que des devis dit
 * « Demander un devis » ; une coiffeuse qui prend des rendez-vous, « Réserver ».
 */
export function actionPrincipale(prestations: Pick<Prestation, 'mecanique'>[] | undefined): string {
  const actives = prestations ?? [];
  if (actives.length === 0) return 'Demander une réservation';
  const mecaniques = new Set(actives.map((p) => p.mecanique));
  if (mecaniques.size === 1) return ACTION_PAR_MECANIQUE[[...mecaniques][0]];
  if (mecaniques.has('instantanee')) return 'Réserver';
  return 'Demander une réservation';
}

export const LIBELLES_MECANIQUE: Record<Mecanique, string> = {
  instantanee: 'Réservation directe',
  demande: 'Sur demande',
  devis: 'Sur devis',
};

export const LIBELLES_FORME: Record<FormeTemps, string> = {
  creneau: 'Rendez-vous',
  journee: 'À la journée',
  recurrence: 'Régulier',
  urgence: 'Urgence',
  delai: 'À livrer',
};

export const LIBELLES_REGLE: Record<ReglePrix, string> = {
  fixe: 'Prix fixe',
  unite: "À l'unité",
  heure: "À l'heure",
  fourchette: 'Fourchette',
  devis: 'Sur devis',
};

/** Le gabarit d'un métier, pour préremplir une nouvelle prestation. */
export async function gabaritDuMetier(categoryId: string): Promise<GabaritMetier | null> {
  const { data } = await supabase.from('categories').select('gabarit').eq('id', categoryId).maybeSingle();
  const gabarit = data?.gabarit as GabaritMetier | undefined;
  return gabarit && gabarit.mecanique ? gabarit : null;
}
