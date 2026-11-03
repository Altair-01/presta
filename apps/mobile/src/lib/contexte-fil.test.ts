import { describe, expect, it, vi } from 'vitest';
import { contexteFil } from './contexte-fil';
import type { ReservationListee } from './reservations';

function reservation(id: string, autres: Partial<ReservationListee> = {}): ReservationListee {
  return { id, client_id: 'client', prestataire: { profil_id: 'pro', nom_entreprise: 'Fictif' },
    statut: 'confirmee', date_evenement: '2026-11-03', etat_prestation: 'a_venir', ...autres } as ReservationListee;
}

describe('contexte unique des actions du fil', () => {
  it('ouvrir une date future ne propose pas de clôturer une autre date passée', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-02T16:00:00Z'));
    try {
      const rs = [reservation('future'), reservation('passee', { date_evenement: '2026-11-02' })];
      const c = contexteFil(rs, 'pro', 'future');
      expect(c.courante?.id).toBe('future'); expect(c.aCloturer).toBeNull();
      expect(contexteFil(rs, 'pro', 'passee').aCloturer?.id).toBe('passee');
    } finally { vi.useRealTimers(); }
  });
  it('la réponse vise la demande sélectionnée, même si une autre attend aussi', () => {
    const rs = [reservation('autre', { statut: 'en_attente' }), reservation('choisie', { statut: 'en_attente' })];
    expect(contexteFil(rs, 'pro', 'choisie').aRepondre?.id).toBe('choisie');
  });
  it('une réservation absente ou terminale ne donne aucune action sur une autre', () => {
    const rs = [reservation('autre', { statut: 'en_attente' }), reservation('annulee', { statut: 'annulee' })];
    for (const id of ['absente', 'annulee']) {
      const c = contexteFil(rs, 'pro', id);
      expect(c.aRepondre).toBeNull(); expect(c.aCloturer).toBeNull(); expect(c.aValider).toBeNull();
    }
    expect(contexteFil(rs, 'pro', 'absente').courante).toBeNull();
  });
  it('le client ne valide pas la prestation déclarée sur une autre réservation', () => {
    const rs = [reservation('a_valider', { etat_prestation: 'declaree_terminee' }), reservation('choisie')];
    expect(contexteFil(rs, 'client', 'choisie').aValider).toBeNull();
    expect(contexteFil(rs, 'client', 'a_valider').aValider?.id).toBe('a_valider');
  });
  it('depuis Messages, choisit le même contexte pour le titre et la réponse', () => {
    const c = contexteFil([reservation('active'), reservation('demande', { statut: 'en_attente' })], 'pro');
    expect(c.courante?.id).toBe('demande'); expect(c.aRepondre).toBe(c.courante);
    expect(c.aValider).toBeNull(); expect(c.aCloturer).toBeNull();
  });
  it('ne propose pas de répondre à une occurrence qui n’est pas tête de série', () => {
    const rs = [reservation('suite', { statut: 'en_attente', serie_id: 'serie', serie_rang: 2, tete_de_serie: false })];
    expect(contexteFil(rs, 'pro', 'suite').aRepondre).toBeNull();
  });
});
