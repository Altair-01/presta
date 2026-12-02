import { describe, expect, it, vi } from 'vitest';
import { creerMemoireSession } from './memoire-session';
const differee = <T>() => { let resolve!: (v: T) => void; let reject!: (e: Error) => void; const promise = new Promise<T>((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const config = (lire: () => Promise<string | null>) => ({ lire, valide: () => true, identifiant: (s: string | null) => s ?? undefined, notifier: vi.fn() });

describe('cache de session et changements de compte', () => {
  it('une lecture anonyme en retard rejoint la session ouverte, sans remettre null', async () => {
    const ancienne = differee<string | null>(); const nouvelle = differee<string | null>();
    const lire = vi.fn().mockReturnValueOnce(ancienne.promise).mockReturnValueOnce(nouvelle.promise);
    const m = creerMemoireSession(config(lire));
    const avant = m.courante(); await Promise.resolve();
    m.invalider(); const apres = m.courante(); await Promise.resolve();
    nouvelle.resolve('client'); expect(await apres).toBe('client');
    ancienne.resolve(null); expect(await avant).toBe('client'); expect(await m.courante()).toBe('client');
    expect(lire).toHaveBeenCalledTimes(2);
  });
  it('un ancien compte en retard ne remplace ni le nouveau cache ni le résultat attendu', async () => {
    const ancienne = differee<string | null>(); const nouvelle = differee<string | null>();
    const m = creerMemoireSession(config(vi.fn().mockReturnValueOnce(ancienne.promise).mockReturnValueOnce(nouvelle.promise)));
    const avant = m.courante(); await Promise.resolve(); m.invalider(); const apres = m.courante(); await Promise.resolve();
    nouvelle.resolve('prestataire'); await apres; ancienne.resolve('client');
    expect(await avant).toBe('prestataire'); expect(await m.courante()).toBe('prestataire');
  });
  it('un rejet ancien ne réinjecte pas le compte précédent après déconnexion', async () => {
    const ancienne = differee<string | null>();
    const m = creerMemoireSession(config(vi.fn().mockReturnValueOnce(ancienne.promise).mockResolvedValueOnce(null)));
    const avant = m.courante(); await Promise.resolve(); m.invalider(); await m.courante();
    ancienne.reject(new Error('réseau')); expect(await avant).toBeNull(); expect(await m.courante()).toBeNull();
  });
  it('la fin d’une ancienne requête ne supprime pas la nouvelle requête en cours', async () => {
    const ancienne = differee<string | null>(); const nouvelle = differee<string | null>();
    const lire = vi.fn().mockReturnValueOnce(ancienne.promise).mockReturnValueOnce(nouvelle.promise);
    const m = creerMemoireSession(config(lire));
    const avant = m.courante(); await Promise.resolve(); m.invalider(); const apres = m.courante(); await Promise.resolve();
    ancienne.resolve('ancien'); await Promise.resolve(); await Promise.resolve();
    expect(m.courante()).toBe(apres); expect(lire).toHaveBeenCalledTimes(2);
    nouvelle.resolve('nouveau'); expect(await avant).toBe('nouveau');
  });
  it('mutualise les lectures et notifie une expiration de session confirmée', async () => {
    const lire = vi.fn().mockResolvedValueOnce('client').mockResolvedValueOnce(null);
    const c = { ...config(lire), valide: (s: string | null) => s === null };
    const m = creerMemoireSession(c); const a = m.courante(); expect(m.courante()).toBe(a); await a;
    expect(await m.courante()).toBeNull(); expect(c.notifier).toHaveBeenCalledWith(null); expect(lire).toHaveBeenCalledTimes(2);
  });
});
