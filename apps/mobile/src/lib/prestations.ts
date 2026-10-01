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
import { dureeLue, t, tm } from './langue';

/**
 * Prestations d'un prestataire, options comprises, dans l'ordre choisi par lui.
 * Le client ne reçoit que les prestations et options actives — la base s'en
 * charge ; le prestataire, lui, voit aussi ce qu'il a mis de côté.
 */
export function usePrestations(prestataireId: string | null | undefined) {
  const [echec, setEchec] = useState(false);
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
      .then(({ data, error }) => {
        if (error) return setEchec(true);
        setEchec(false);
        const liste = ((data ?? []) as unknown as PrestationAvecOptions[]).map((p) => ({
          ...p,
          prestation_options: [...p.prestation_options].sort((a, b) => a.ordre - b.ordre),
        }));
        setPrestations(liste);
      });
  }, [prestataireId]);

  useEffect(charger, [charger]);
  return { prestations, echec, recharger: charger };
}

/** Le prix tel que le client doit le lire, selon la règle de la prestation. */
export function prixAffiche(p: Pick<Prestation, 'regle_prix' | 'prix_fcfa' | 'prix_max_fcfa' | 'unite'>): string {
  switch (p.regle_prix) {
    case 'fixe':
      return p.prix_fcfa !== null ? fcfa(p.prix_fcfa) : t('Prix à préciser');
    case 'unite':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / ${p.unite ? tm(p.unite) : t('unité')}` : t('Prix à préciser');
    case 'heure':
      return p.prix_fcfa !== null ? `${fcfa(p.prix_fcfa)} / h` : t('Prix à préciser');
    case 'fourchette':
      return p.prix_fcfa !== null && p.prix_max_fcfa !== null
        ? t('{min} à {max}', { min: fcfa(p.prix_fcfa), max: fcfa(p.prix_max_fcfa) })
        : t('Prix à préciser');
    case 'devis':
      // « Sur devis » tout court laisse le client sans repère ; un plancher en donne un.
      return p.prix_fcfa !== null ? t('Sur devis · dès {prix}', { prix: fcfa(p.prix_fcfa) }) : t('Sur devis');
  }
}

/** « 1 h 30 », « 45 min » ; « 1 h 30 min » en anglais. */
export function dureeAffichee(minutes: number | null): string | null {
  return minutes ? dureeLue(minutes) : null;
}

/** Ce qu'on fait d'une prestation, dit du côté du client. */
export const ACTION_PAR_MECANIQUE: Record<Mecanique, string> = {
  instantanee: t('Réserver'),
  demande: t('Demander une date'),
  devis: t('Demander un devis'),
};

/**
 * L'action principale de la fiche. Une fiche qui ne fait que des devis dit
 * « Demander un devis » ; une coiffeuse qui prend des rendez-vous, « Réserver ».
 */
export function actionPrincipale(prestations: Pick<Prestation, 'mecanique'>[] | undefined): string {
  const actives = prestations ?? [];
  if (actives.length === 0) return t('Demander une réservation');
  const mecaniques = new Set(actives.map((p) => p.mecanique));
  if (mecaniques.size === 1) return ACTION_PAR_MECANIQUE[[...mecaniques][0]];
  if (mecaniques.has('instantanee')) return t('Réserver');
  return t('Demander une réservation');
}

export const LIBELLES_MECANIQUE: Record<Mecanique, string> = {
  instantanee: t('Réservation directe'),
  demande: t('Sur demande'),
  devis: t('Sur devis'),
};

export const LIBELLES_FORME: Record<FormeTemps, string> = {
  creneau: t('Rendez-vous'),
  journee: t('À la journée'),
  recurrence: t('Régulier'),
  urgence: t('Urgence'),
  delai: t('À livrer'),
};

export const LIBELLES_REGLE: Record<ReglePrix, string> = {
  fixe: t('Prix fixe'),
  unite: t('À l\'unité'),
  heure: t('À l\'heure'),
  fourchette: t('Fourchette'),
  devis: t('Sur devis'),
};

/** Le gabarit d'un métier, pour préremplir une nouvelle prestation. */
export async function gabaritDuMetier(categoryId: string): Promise<GabaritMetier | null> {
  const { data } = await supabase.from('categories').select('gabarit').eq('id', categoryId).maybeSingle();
  const gabarit = data?.gabarit as GabaritMetier | undefined;
  return gabarit && gabarit.mecanique ? gabarit : null;
}
