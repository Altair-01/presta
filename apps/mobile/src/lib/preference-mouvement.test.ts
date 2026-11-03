import { beforeEach, describe, expect, it, vi } from 'vitest';

type Module = typeof import('./preference-mouvement');

/** Imitation d'`AccessibilityInfo` : lecture initiale tenue en main, événements émis à la demande. */
function source(lecture: 'attente' | 'echec' | boolean = 'attente') {
  const ecouteurs = new Set<(reduit: boolean) => void>();
  let resoudre: (reduit: boolean) => void = () => {};
  return {
    ecouteurs,
    isReduceMotionEnabled: () =>
      lecture === 'attente'
        ? new Promise<boolean>((r) => { resoudre = r; })
        : lecture === 'echec'
          ? Promise.reject(new Error('lecture impossible'))
          : Promise.resolve(lecture),
    addEventListener: (_: 'reduceMotionChanged', rappel: (reduit: boolean) => void) => {
      ecouteurs.add(rappel);
      return { remove: () => ecouteurs.delete(rappel) };
    },
    emettre: (reduit: boolean) => ecouteurs.forEach((f) => f(reduit)),
    repondre: async (reduit: boolean) => {
      resoudre(reduit);
      await Promise.resolve();
    },
  };
}

const attendre = () => new Promise((r) => setTimeout(r, 0));

describe('préférence « Réduire les animations »', () => {
  // La valeur connue est partagée par tout le module : un module neuf par cas.
  let m: Module;
  beforeEach(async () => {
    vi.resetModules();
    m = await import('./preference-mouvement');
  });

  it('suit la lecture initiale, puis les changements', async () => {
    const s = source();
    const recu: boolean[] = [];
    m.suivrePreferenceMouvement(s, (v) => recu.push(v));
    await s.repondre(true);
    s.emettre(false);
    expect(recu).toEqual([true, false]);
    expect(m.preferenceMouvementConnue()).toBe(false);
  });

  it('une lecture initiale arrivée après un changement plus récent est ignorée', async () => {
    const s = source();
    const recu: boolean[] = [];
    m.suivrePreferenceMouvement(s, (v) => recu.push(v));
    s.emettre(true); // la personne vient de réduire les animations…
    await s.repondre(false); // …la lecture partie avant revient périmée
    expect(recu).toEqual([true]);
    expect(m.preferenceMouvementConnue()).toBe(true);
  });

  it('une réponse arrivée après le désabonnement ne change ni l’écran ni la valeur partagée', async () => {
    const s = source();
    const recu: boolean[] = [];
    const arreter = m.suivrePreferenceMouvement(s, (v) => recu.push(v));
    s.emettre(true);
    arreter();
    expect(s.ecouteurs.size).toBe(0);
    await s.repondre(false);
    expect(recu).toEqual([true]);
    expect(m.preferenceMouvementConnue()).toBe(true);

    // Écran monté ensuite : il part de la bonne valeur.
    const s2 = source();
    m.suivrePreferenceMouvement(s2, () => {});
    expect(m.preferenceMouvementConnue()).toBe(true);
  });

  it('une lecture qui échoue garde la dernière valeur connue, sans erreur non traitée', async () => {
    const s = source();
    m.suivrePreferenceMouvement(s, () => {});
    s.emettre(true);
    const recu: boolean[] = [];
    m.suivrePreferenceMouvement(source('echec'), (v) => recu.push(v));
    await attendre();
    expect(recu).toEqual([]);
    expect(m.preferenceMouvementConnue()).toBe(true);
  });
});
