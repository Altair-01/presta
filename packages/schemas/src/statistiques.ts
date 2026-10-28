// Statistiques du prestataire (lot P1-5, 28/10/2026) : périodes proposées, partagées par le site et
// l'appli. Le calcul est en base (`mes_statistiques`).

export type Periode = '30j' | '3m' | '12m';

/** Bornes AAAA-MM-JJ d'une période qui finit aujourd'hui (heure de Dakar = UTC). */
export function bornesPeriode(p: Periode, maintenant: Date = new Date()): { depuis: string; jusqua: string } {
  const fin = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate()));
  const debut = new Date(fin);
  if (p === '30j') debut.setUTCDate(debut.getUTCDate() - 29);
  else debut.setUTCMonth(debut.getUTCMonth() - (p === '3m' ? 3 : 12));
  return { depuis: debut.toISOString().slice(0, 10), jusqua: fin.toISOString().slice(0, 10) };
}
