'use client';

export const PERIODES = ['jour', '7j', '30j', '3m', '12m'] as const;

/** Bornes d'une période nommée (ou personnalisée si du et au sont fournis). */
export function bornes(periode: string, du: string, au: string): { du: string; au: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const aujourdhui = new Date();
  if (du && au) return { du, au };
  const debut = new Date(aujourdhui);
  switch (periode) {
    case 'jour':
      break;
    case '7j':
      debut.setDate(debut.getDate() - 6);
      break;
    case '3m':
      debut.setMonth(debut.getMonth() - 3);
      break;
    case '12m':
      debut.setFullYear(debut.getFullYear() - 1);
      break;
    default:
      debut.setDate(debut.getDate() - 29);
  }
  return { du: iso(debut), au: iso(aujourdhui) };
}
