import type { Notification } from '@presta/types';
export type NotificationLiee = Notification & {
  reservation: { conversation_id: string | null; litiges?: { id: string; created_at: string }[] } | null;
};
/** Les relations embarquées sont lues sous la session et les règles RLS du destinataire. */
export function destinationNotification(n: NotificationLiee): string | null {
  // Annonce d'une nouvelle version des textes : les conditions (06/11/2026).
  if (n.type === 'annonce') return '/conditions';
  if (!n.reservation_id) return n.type === 'litige' ? '/litiges' : null;
  if (!n.reservation) return null;
  if (n.type === 'litige') {
    if (!n.reservation.litiges) return '/litiges'; // API indisponible : accès à la liste, sans inventer de dossier.
    const litige = [...n.reservation.litiges].sort((a,b) => b.created_at.localeCompare(a.created_at))[0];
    return litige ? `/litiges/${litige.id}` : null;
  }
  if (n.type === 'prestation_terminee') return `/avis/${n.reservation_id}`;
  return n.reservation.conversation_id ? `/messages/${n.reservation.conversation_id}?reservation=${encodeURIComponent(n.reservation_id)}` : null;
}
