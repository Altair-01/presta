import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

/**
 * Build 30 (06/11/2026) : sur une prestation livrée à une date (couture), l'indicateur de
 * chargement tournait sans fin sur le calendrier. L'écran passait `jours={null}` pour dire
 * « pas d'état de disponibilité », alors que `null` veut dire « en cours de chargement ».
 * Contrat vérifié ici : `null` → indicateur ; `{}` → pas d'indicateur, jours à venir choisissables.
 */
vi.mock('react-native', () => ({
  View: 'View',
  Pressable: 'Pressable',
  ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (x: unknown) => x },
}));
vi.mock('./Typo', () => ({ Typo: 'Typo' }));
vi.mock('./Icone', () => ({ Icone: 'Icone' }));
vi.mock('../theme', () => ({
  radius: new Proxy({}, { get: () => 8 }),
  size: new Proxy({}, { get: () => 44 }),
  spacing: new Proxy({}, { get: () => 8 }),
  useTheme: () => ({
    c: new Proxy(
      { jours: new Proxy({}, { get: () => ({ fond: '#fff', bordure: '#000', texte: '#000' }) }) },
      { get: (cible, cle) => (cle in cible ? (cible as Record<string | symbol, unknown>)[cle] : '#000') },
    ),
  }),
}));
vi.mock('../lib/calendrier', () => ({
  iso: (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
}));
vi.mock('../lib/langue', () => ({ t: (s: string) => s, locale: () => 'fr-FR' }));

const { Calendrier } = await import('./Calendrier');

function rendre(jours: Record<string, never> | null) {
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      createElement(Calendrier, {
        annee: demain.getFullYear(),
        mois: demain.getMonth(),
        jours,
        debut: null,
        onChoisir: () => {},
        onMois: () => {},
        toutSelectionnable: true,
        sansLegende: true,
      }),
    );
  });
  return { r };
}

describe('Calendrier', () => {
  it('montre l’indicateur tant que les jours chargent (null)', () => {
    const { r } = rendre(null);
    expect(r.root.findAllByType('ActivityIndicator' as never)).toHaveLength(1);
  });

  it('sans état de disponibilité ({}), aucun indicateur et demain se choisit', () => {
    const { r } = rendre({});
    expect(r.root.findAllByType('ActivityIndicator' as never)).toHaveLength(0);
    const jours = r.root.findAll(
      (n) => (n.type as unknown) === 'Pressable' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityState,
    );
    const demain = new Date();
    demain.setDate(demain.getDate() + 1);
    const libre = jours.find((n) => n.props.accessibilityLabel.startsWith(`${demain.getDate()} `));
    expect(libre?.props.disabled).toBe(false);
  });
});
