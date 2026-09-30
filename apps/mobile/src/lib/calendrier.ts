import { useCallback, useEffect, useRef, useState } from 'react';
import type { JourCalendrier } from '@presta/types';
import { supabase } from './supabase';
import { heureLue } from './langue';

/** « 2026-10-05 » en date locale, sans décalage de fuseau. */
export function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${j}`;
}

export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** « 14h00 » en français, « 14:00 » en anglais. */
export function heureLisible(minutes: number): string {
  return heureLue(minutes);
}

/**
 * Jours d'un mois donné, avec leur état chez le prestataire. Les jours sont
 * rangés avec le mois qu'ils décrivent, et seule la dernière demande compte :
 * en changeant vite de mois, la réponse du mois quitté ne s'affiche pas sur le
 * suivant.
 */
export function useCalendrier(prestataireId: string | null | undefined, annee: number, mois: number) {
  const cle = `${prestataireId}/${annee}-${mois}`;
  const [charge, setCharge] = useState<{ cle: string; jours: Record<string, JourCalendrier> } | null>(null);
  const derniere = useRef(0);

  const charger = useCallback(() => {
    if (!prestataireId) return;
    const demande = ++derniere.current;
    const du = iso(new Date(annee, mois, 1));
    const au = iso(new Date(annee, mois + 1, 0));
    supabase
      .rpc('calendrier_prestataire', { presta: prestataireId, du, au })
      .then(({ data }) => {
        if (demande !== derniere.current) return;
        const parJour: Record<string, JourCalendrier> = {};
        for (const j of (data ?? []) as JourCalendrier[]) parJour[j.jour] = j;
        setCharge({ cle: `${prestataireId}/${annee}-${mois}`, jours: parJour });
      });
  }, [prestataireId, annee, mois]);

  useEffect(charger, [charger]);
  return { jours: charge?.cle === cle ? charge.jours : null, recharger: charger };
}

/**
 * Les `n` prochains jours, aujourd'hui compris, et leur état chez le
 * prestataire : de quoi dire sur la fiche, avant toute demande, quand il est
 * libre.
 */
export function useProchainsJours(prestataireId: string | undefined, n = 14) {
  const [jours, setJours] = useState<JourCalendrier[] | null>(null);
  useEffect(() => {
    if (!prestataireId) return;
    const aujourdhui = new Date();
    const dernier = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate() + n - 1);
    supabase
      .rpc('calendrier_prestataire', { presta: prestataireId, du: iso(aujourdhui), au: iso(dernier) })
      .then(({ data }) => setJours(((data ?? []) as JourCalendrier[]).filter((j) => j.etat !== 'passe')));
  }, [prestataireId, n]);
  return jours;
}

/**
 * Heures de début possibles pour une durée donnée, par pas de 30 minutes :
 * le créneau doit tenir dans une plage d'ouverture et ne chevaucher aucune
 * réservation confirmée. Même règle que creneau_disponible côté serveur.
 */
export function heuresPossibles(jour: JourCalendrier, dureeMinutes: number): number[] {
  // Aujourd'hui, les heures déjà passées ne se proposent plus (heure de Dakar :
  // UTC, sans heure d'été — même règle que le serveur).
  const maintenant = new Date();
  const passees = jour.jour === maintenant.toISOString().slice(0, 10) ? maintenant.getUTCHours() * 60 + maintenant.getUTCMinutes() : -1;
  const debuts: number[] = [];
  for (const [ouverture, fermeture] of jour.ouvertures) {
    for (let debut = ouverture; debut + dureeMinutes <= fermeture; debut += 30) {
      const fin = debut + dureeMinutes;
      const libre = jour.occupations.every(([o, f]) => f <= debut || o >= fin);
      if (libre && debut > passees) debuts.push(debut);
    }
  }
  return debuts;
}
