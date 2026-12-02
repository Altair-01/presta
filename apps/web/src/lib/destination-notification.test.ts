import { describe, expect, it } from 'vitest';
import { destinationNotification, type NotificationLiee } from './destination-notification';
const notification = (champs: Partial<NotificationLiee> = {}) => ({
  id: 'notification', type: 'reservation_confirmee', reservation_id: 'reservation-25',
  reservation: { conversation_id: 'fil', litiges: [] }, ...champs,
}) as NotificationLiee;
describe('destination d’une notification sous RLS', () => {
  it('garde l’identifiant exact de réservation dans le lien du fil', () => {
    expect(destinationNotification(notification())).toBe('/messages/fil?reservation=reservation-25');
  });
  it('ne remplace pas une relation masquée ou supprimée par une réservation accessible', () => {
    expect(destinationNotification(notification({ reservation: null }))).toBeNull();
  });
  it('ouvre directement le dernier dossier de litige visible de cette réservation', () => {
    const n = notification({ type: 'litige', reservation: { conversation_id: 'fil', litiges: [{ id: 'ancien', created_at: '2020-01-01' }, { id: 'recent', created_at: '2026-11-04' }] } });
    expect(destinationNotification(n)).toBe('/litiges/recent');
    expect(destinationNotification(notification({ type: 'litige' }))).toBeNull();
    expect(destinationNotification(notification({ type: 'litige', reservation: { conversation_id: 'fil' } }))).toBe('/litiges');
  });
  it('conserve les destinations de fin de prestation et de notification sans réservation', () => {
    expect(destinationNotification(notification({ type: 'prestation_terminee' }))).toBe('/avis/reservation-25');
    expect(destinationNotification(notification({ reservation_id: null, reservation: null }))).toBeNull();
  });
  it('mène l’annonce d’une nouvelle version des textes aux conditions', () => {
    expect(destinationNotification(notification({ type: 'annonce', reservation_id: null, reservation: null }))).toBe('/conditions');
  });
});
