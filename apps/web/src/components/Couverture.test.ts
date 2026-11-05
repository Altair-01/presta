import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it } from 'vitest';
import { useVignette } from './Couverture';

/**
 * Repli des couvertures (R28-1, revue du 05/11/2026) : vignette → original → rien, pour UNE
 * photo ; une autre photo reçue par la même instance repart de sa vignette. Le vrai hook, sans
 * DOM ni réseau : les adresses images.invalid ne sont jamais contactées.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = 'https://images.invalid/storage/v1/object/public/fiches/u1/a.jpg';
const A_VIGNETTE = 'https://images.invalid/storage/v1/object/public/fiches/u1/vignettes/a.jpg';
const B = 'https://images.invalid/storage/v1/object/public/fiches/u1/b.jpg';
const B_VIGNETTE = 'https://images.invalid/storage/v1/object/public/fiches/u1/vignettes/b.jpg';

let arbre: ReactTestRenderer | null = null;
let rendus = 0;
const compter = () => {
  rendus += 1;
};
/** Le hook rendu tel quel dans un élément témoin, lu ensuite par l'arbre de test. */
function Banc({ photo, auRendu }: { photo: string | null; auRendu: () => void }) {
  auRendu();
  return createElement('temoin', { vignette: useVignette(photo) });
}
const sonde = {
  get courant(): ReturnType<typeof useVignette> {
    return arbre!.root.findByType('temoin' as never).props.vignette;
  },
  get rendus() {
    return rendus;
  },
};
/** Une erreur de chargement telle que la verrait l'image affichée (adresse `src`). */
const erreur = (src: string | null) => ({ currentTarget: { getAttribute: () => src } as unknown as HTMLImageElement });

async function monter(photo: string | null) {
  await act(async () => {
    arbre = create(createElement(Banc, { photo, auRendu: compter }));
  });
}
async function changer(photo: string | null) {
  await act(async () => arbre!.update(createElement(Banc, { photo, auRendu: compter })));
}
async function echec(src: string | null = sonde.courant.src) {
  await act(async () => sonde.courant.onError(erreur(src)));
}

afterEach(async () => {
  await act(async () => arbre?.unmount());
  arbre = null;
});

describe('useVignette', () => {
  it('A refusée (vignette puis original), puis B sans démontage : B est tentée', async () => {
    await monter(A);
    expect(sonde.courant.src).toBe(A_VIGNETTE);
    await echec();
    expect(sonde.courant.src).toBe(A);
    await echec();
    expect(sonde.courant.src).toBeNull();
    await changer(B);
    expect(sonde.courant.src).toBe(B_VIGNETTE);
    await echec();
    expect(sonde.courant.src).toBe(B);
  });

  it('A refusée deux fois : le repli tient, sans boucle de rendus', async () => {
    await monter(A);
    await echec();
    await echec();
    expect(sonde.courant.src).toBeNull();
    const avant = sonde.rendus;
    await echec(A); // une erreur tardive de l'original ne relance rien
    await echec(null);
    await changer(A);
    expect(sonde.courant.src).toBeNull();
    expect(sonde.rendus - avant).toBeLessThanOrEqual(1);
  });

  it('sans photo, puis une photo : le chargement reprend', async () => {
    await monter(null);
    expect(sonde.courant.src).toBeNull();
    await echec(null);
    expect(sonde.courant.src).toBeNull();
    await changer(B);
    expect(sonde.courant.src).toBe(B_VIGNETTE);
  });

  it('vignette refusée mais original valide : l’original reste', async () => {
    await monter(A);
    await echec();
    expect(sonde.courant.src).toBe(A);
    // Aucune autre erreur : rien ne bouge au rendu suivant.
    await changer(A);
    expect(sonde.courant.src).toBe(A);
  });

  it('l’erreur d’une ancienne adresse ne condamne pas la nouvelle', async () => {
    await monter(A);
    await changer(B);
    await echec(A_VIGNETTE); // arrive après le changement
    expect(sonde.courant.src).toBe(B_VIGNETTE);
    await echec(A);
    expect(sonde.courant.src).toBe(B_VIGNETTE);
  });
});
