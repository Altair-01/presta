import { describe, expect, it } from 'vitest';
import { contexteFilWeb } from './contexte-fil';
import type { ReservationListee } from './reservations';
const reservation = (id: string, champs: Partial<ReservationListee> = {}) => ({
  id, client_id: 'client', prestataire: { profil_id: 'pro' }, statut: 'confirmee',
  etat_prestation: 'a_venir', date_evenement: '2000-01-02', tete_de_serie: true,
  ...champs,
}) as ReservationListee;
describe('contexte explicite d’une réservation web', () => {
  it('garde le 25 novembre sélectionné et ne propose pas la clôture d’une date passée', () => {
    const rs = [reservation('passee'), reservation('future', { date_evenement: '2099-11-25' })];
    const contexte = contexteFilWeb(rs, 'pro', 'future');
    expect(contexte.courante?.id).toBe('future'); expect(contexte.aCloturer).toBeNull();
    expect(contexteFilWeb(rs, 'pro', 'passee').aCloturer?.id).toBe('passee');
  });
  it('un identifiant absent, inaccessible ou vide n’ouvre jamais les actions d’une autre date', () => {
    for (const id of ['autre-compte', '', 'id-invalide']) {
      const c = contexteFilWeb([reservation('accessible')], 'pro', id);
      expect([c.courante,c.aRepondre,c.aCloturer,c.aValider,c.declaree,c.contestee]).toEqual([null,null,null,null,null,null]);
    }
  });
  it('une demande choisie n’est pas remplacée par une autre demande en attente', () => {
    const rs = [reservation('A', { statut: 'en_attente' }), reservation('B', { statut: 'en_attente' })];
    expect(contexteFilWeb(rs, 'pro', 'B').aRepondre?.id).toBe('B');
  });
  it('une réservation refusée ne récupère ni la validation ni la clôture d’une autre', () => {
    const rs = [reservation('refusee', { statut: 'refusee' }), reservation('a-valider', { etat_prestation: 'declaree_terminee' })];
    const c = contexteFilWeb(rs, 'client', 'refusee'); expect(c.aValider).toBeNull(); expect(c.aCloturer).toBeNull();
  });
  it('n’autorise pas une réponse de série sur une date autre que sa tête', () => {
    const r = reservation('suite', { statut: 'en_attente', serie_id: 'serie', tete_de_serie: false });
    expect(contexteFilWeb([r], 'pro', 'suite').aRepondre).toBeNull();
  });
});
