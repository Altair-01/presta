import { useCallback, useEffect, useState } from 'react';
import type { JourCalendrier } from '@presta/types';
import { supabase } from './supabase';

/** « 2026-10-05 » en date locale, sans décalage de fuseau. */
export function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${j}`;
}

export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** « 14h00 » */
export function heureLisible(minutes: number): string {
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

/** Jours d'un mois donné, avec leur état chez le prestataire. */
export function useCalendrier(prestataireId: string | null | undefined, annee: number, mois: number) {
  const [jours, setJours] = useState<Record<string, JourCalendrier> | null>(null);

  const charger = useCallback(() => {
    if (!prestataireId) return;
    const du = iso(new Date(annee, mois, 1));
    const au = iso(new Date(annee, mois + 1, 0));
    setJours(null);
    supabase
      .rpc('calendrier_prestataire', { presta: prestataireId, du, au })
      .then(({ data }) => {
        const parJour: Record<string, JourCalendrier> = {};
        for (const j of (data ?? []) as JourCalendrier[]) parJour[j.jour] = j;
        setJours(parJour);
      });
  }, [prestataireId, annee, mois]);

  useEffect(charger, [charger]);
  return { jours, recharger: charger };
}

/**
 * Heures de début possibles pour une durée donnée, par pas de 30 minutes :
 * le créneau doit tenir dans une plage d'ouverture et ne chevaucher aucune
 * réservation confirmée. Même règle que creneau_disponible côté serveur.
 */
export function heuresPossibles(jour: JourCalendrier, dureeMinutes: number): number[] {
  const debuts: number[] = [];
  for (const [ouverture, fermeture] of jour.ouvertures) {
    for (let debut = ouverture; debut + dureeMinutes <= fermeture; debut += 30) {
      const fin = debut + dureeMinutes;
      const libre = jour.occupations.every(([o, f]) => f <= debut || o >= fin);
      if (libre) debuts.push(debut);
    }
  }
  return debuts;
}
