/** Ordre total (date, ID) : deux messages horodatés à l'identique restent paginables. */
export function messagesAvant(message: { id: string; created_at: string }): string {
  return `created_at.lt.${message.created_at},and(created_at.eq.${message.created_at},id.lt.${message.id})`;
}

export function presDuBas(position: {
  contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number };
}): boolean {
  return position.contentSize.height - position.layoutMeasurement.height - position.contentOffset.y <= 80;
}
import type { Message } from '@presta/types';

/** Déduplique lecture, pagination et écho temps réel ; un accusé ne redevient pas non lu. */
export function fusionnerMessages(anciens: readonly Message[], nouveaux: readonly Message[]): Message[] {
  const parId = new Map(anciens.map((m) => [m.id, m]));
  for (const message of nouveaux) {
    const precedent = parId.get(message.id);
    parId.set(message.id, { ...message, lu_le: message.lu_le ?? precedent?.lu_le ?? null });
  }
  return [...parId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}
