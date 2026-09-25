import type { JourCalendrier } from '@presta/types';

/** « 2026-10-05 » en date locale, sans décalage de fuseau. */
export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** « 14h00 » */
export function heureLisible(minutes: number): string {
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * Heures de début possibles, par pas de 30 minutes : le créneau tient dans une
 * plage d'ouverture et ne touche aucune plage complète. Même règle que le serveur.
 */
export function heuresPossibles(jour: JourCalendrier, dureeMinutes: number): number[] {
  const debuts: number[] = [];
  for (const [ouverture, fermeture] of jour.ouvertures) {
    for (let debut = ouverture; debut + dureeMinutes <= fermeture; debut += 30) {
      const fin = debut + dureeMinutes;
      if (jour.occupations.every(([o, f]) => f <= debut || o >= fin)) debuts.push(debut);
    }
  }
  return debuts;
}
