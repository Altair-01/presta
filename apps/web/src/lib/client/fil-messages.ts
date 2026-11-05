import type { Message } from '@presta/types';

/** Ordre total, y compris quand plusieurs insertions ont la même date. */
export function fusionnerMessages(avant: readonly Message[], recus: readonly Message[]) {
  const parId = new Map(avant.map((m) => [m.id, m]));
  recus.forEach((m) => parId.set(m.id, { ...m, lu_le: m.lu_le ?? parId.get(m.id)?.lu_le ?? null }));
  return [...parId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function visiblePourLecture(rect: { top: number; bottom: number; height: number; width: number }, haut: number, bas: number) {
  const hauteur = Math.max(0, Math.min(rect.bottom, bas) - Math.max(rect.top, haut));
  return rect.width > 0 && rect.height > 0 && bas > haut && hauteur >= Math.min(rect.height * .6, (bas - haut) * .5);
}

export function curseurMessages(m: Pick<Message, 'id' | 'created_at'>) {
  return `created_at.lt.${m.created_at},and(created_at.eq.${m.created_at},id.lt.${m.id})`;
}
