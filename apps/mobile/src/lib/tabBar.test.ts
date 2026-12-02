import { describe, expect, it, vi } from 'vitest';

const zone = vi.hoisted(() => ({ bas: 0 }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: zone.bas }) }));
vi.mock('../theme', () => ({ size: { tabBar: 70 } }));

import { useBasTabBar, useMargeSousTabBar } from './tabBar';

describe('marge sous la tab bar', () => {
  it('garde 104 quand la zone sûre ne dépasse pas 20 (sans barre de navigation)', () => {
    zone.bas = 0;
    expect(useBasTabBar()).toBe(20);
    expect(useMargeSousTabBar()).toBe(104);
  });

  it('suit la barre quand la zone sûre la fait monter (Android à boutons, indicateur iOS)', () => {
    for (const bas of [34, 48]) {
      zone.bas = bas;
      // Le contenu finit 14 au-dessus du haut de la barre, où qu'elle soit.
      expect(useMargeSousTabBar() - (useBasTabBar() + 70)).toBe(14);
      expect(useMargeSousTabBar()).toBe(70 + bas + 14);
    }
  });
});
