import { describe, expect, it, vi } from 'vitest';
import { suivreCompteursActivite, type CompteursActivite, type TypeCompteur } from './compteurs-activite';
function source() {
  const demandes: Array<{ type: TypeCompteur; resolve: (n: number | null) => void }> = [];
  const lire = (type: TypeCompteur) => new Promise<number | null>((resolve) => demandes.push({ type, resolve }));
  const etats: CompteursActivite[] = [];
  const suivi = suivreCompteursActivite('client-A', lire, (e) => etats.push(e));
  return { demandes, etats, suivi };
}
describe('compteurs privés d’activité', () => {
  it('distingue un compteur inconnu de zéro et lit les deux sources en parallèle', async () => {
    const s = source(); expect(s.etats[0]).toEqual({ compte: 'client-A', messages: null, notifications: null });
    const attente = s.suivi.recharger(); expect(s.demandes.map((d) => d.type)).toEqual(['messages', 'notifications']);
    s.demandes[0].resolve(0); s.demandes[1].resolve(125); await attente;
    expect(s.etats.at(-1)).toEqual({ compte: 'client-A', messages: 0, notifications: 125 });
  });
  it('ignore une ancienne réponse qui arrive après l’actualisation du même compteur', async () => {
    const s = source(); const ancienne = s.suivi.charger('messages'); const recente = s.suivi.charger('messages');
    s.demandes[1].resolve(2); await recente; s.demandes[0].resolve(9); await ancienne;
    expect(s.etats.at(-1)?.messages).toBe(2);
  });
  it('ne publie plus après changement de compte ou démontage', async () => {
    const s = source(); const attente = s.suivi.recharger(); s.suivi.arreter();
    s.demandes[0].resolve(32); s.demandes[1].resolve(21); await attente;
    expect(s.etats).toHaveLength(1); await s.suivi.charger('messages'); expect(s.demandes).toHaveLength(2);
  });
  it('ne transforme ni une erreur ni un nombre invalide en un faux zéro', async () => {
    const etats: CompteursActivite[] = [];
    const lire = vi.fn(async () => { throw new Error('réseau'); });
    const s = suivreCompteursActivite('B', lire, (e) => etats.push(e)); await s.recharger();
    expect(etats.at(-1)).toEqual({ compte: 'B', messages: null, notifications: null });
    const invalide = suivreCompteursActivite('B', async () => -1, (e) => etats.push(e)); await invalide.recharger();
    expect(etats.at(-1)?.messages).toBeNull();
  });
});
