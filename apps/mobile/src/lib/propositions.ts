import { useCallback, useEffect, useState } from 'react';
import type { LigneDevis, Proposition } from '@presta/types';
import { supabase } from './supabase';
import { messageCreneauRefuse } from './reservations';
import { t } from './langue';

/** Un devis envoyé dont la validité est passée n'engage plus le prestataire. */
export function estExpiree(p: Proposition): boolean {
  return p.statut === 'envoyee' && new Date(p.valable_jusqu_au).getTime() < Date.now();
}

export function libelleStatutDevis(p: Proposition): string {
  if (estExpiree(p)) return t('Expiré');
  switch (p.statut) {
    case 'envoyee':
      return t('En attente de réponse');
    case 'acceptee':
      return t('Accepté');
    case 'refusee':
      return t('Refusé');
    case 'remplacee':
      return t('Remplacé par un nouveau devis');
  }
}

/**
 * Les devis des réservations d'une conversation. `cle` change quand le fil
 * bouge : un devis envoyé, accepté ou refusé y écrit toujours un message.
 */
export function usePropositions(reservationIds: string[], cle: number) {
  const [propositions, setPropositions] = useState<Proposition[]>([]);
  const ids = reservationIds.join(',');

  const charger = useCallback(() => {
    if (!ids) {
      setPropositions([]);
      return;
    }
    supabase
      .from('propositions')
      .select('*')
      .in('reservation_id', ids.split(','))
      .order('created_at', { ascending: false })
      .then(({ data }) => setPropositions((data ?? []) as Proposition[]));
  }, [ids]);

  useEffect(charger, [charger, cle]);

  return { propositions, recharger: charger };
}

export async function chargerDevisEnCours(reservationId: string): Promise<Proposition | null> {
  const { data } = await supabase
    .from('propositions')
    .select('*')
    .eq('reservation_id', reservationId)
    .eq('statut', 'envoyee')
    .maybeSingle();
  return (data as Proposition | null) ?? null;
}

/** Envoie un devis ; le précédent, s'il attendait encore, est remplacé. */
export async function proposerDevis(
  reservationId: string,
  lignes: LigneDevis[],
  message: string,
  validiteJours: number,
): Promise<string | null> {
  const { error } = await supabase.rpc('proposer_devis', {
    reservation: reservationId,
    lignes,
    message: message.trim() || undefined,
    validite_jours: validiteJours,
  });
  if (!error) return null;
  if (error.hint === 'demande_close') return t('Cette demande n’attend plus de réponse.');
  if (error.hint === 'lignes_invalides') return t('Chaque ligne a besoin d’un libellé et d’un montant.');
  if (error.hint === 'total_invalide') return t('Le total du devis doit être supérieur à zéro.');
  if (error.hint === 'bloque') return t('Vous ne pouvez plus écrire dans cette conversation.');
  return t('Devis non envoyé. Vérifiez votre connexion, puis réessayez.');
}

/** Réponse du client. Accepter confirme la réservation au prix du devis. */
export async function repondreDevis(propositionId: string, accepter: boolean): Promise<string | null> {
  const { error } = await supabase.rpc('repondre_devis', { proposition: propositionId, accepter });
  if (!error) return null;
  if (error.hint === 'devis_expire') return t('Ce devis a expiré. Demandez-en un nouveau au prestataire.');
  if (error.hint === 'devis_clos') return t('Ce devis a déjà reçu une réponse.');
  if (error.hint === 'demande_close') return t('Cette demande est close.');
  if (error.hint === 'creneau_indisponible') return messageCreneauRefuse(error.details, true);
  if (error.hint === 'bloque') return t('Vous ne pouvez plus écrire dans cette conversation.');
  return t('Réponse non enregistrée. Vérifiez votre connexion, puis réessayez.');
}
