import { describe, expect, it } from 'vitest';
import type { Message } from '@presta/types';
import { curseurMessages, fusionnerMessages, visiblePourLecture } from './fil-messages';
const m = (id: string, date = '2026-11-04T10:00:00Z', lu: string | null = null) => ({ id, created_at: date, lu_le: lu }) as Message;
describe('ordre et pagination du fil web', () => {
  it('dédoublonne la réponse d’envoi et le temps réel, trie aussi les dates égales', () => {
    expect(fusionnerMessages([m('b')], [m('b'), m('a'), m('c', '2026-11-04T11:00:00Z')]).map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });
  it('un ancien écho non lu ne remplace pas un accusé connu', () => {
    expect(fusionnerMessages([m('a', undefined, '2026-11-04T12:00:00Z')], [m('a')])[0].lu_le).toBe('2026-11-04T12:00:00Z');
  });
  it('inclut l’identifiant dans le curseur pour ne pas perdre les messages d’une même date', () => {
    expect(curseurMessages(m('b'))).toBe('created_at.lt.2026-11-04T10:00:00Z,and(created_at.eq.2026-11-04T10:00:00Z,id.lt.b)');
  });
});
describe('visibilité dans la zone effectivement lisible', () => {
  it('ne compte pas les bulles recouvertes par l’en-tête ou le composeur', () => {
    expect(visiblePourLecture({ top: 0, bottom: 60, height: 60, width: 300 }, 100, 700)).toBe(false);
    expect(visiblePourLecture({ top: 710, bottom: 790, height: 80, width: 300 }, 100, 700)).toBe(false);
    expect(visiblePourLecture({ top: 200, bottom: 300, height: 100, width: 0 }, 100, 700)).toBe(false);
  });
  it('exige 60 % d’une bulle ou la moitié de la zone pour une très grande pièce', () => {
    expect(visiblePourLecture({ top: 650, bottom: 750, height: 100, width: 300 }, 100, 700)).toBe(false);
    expect(visiblePourLecture({ top: 640, bottom: 740, height: 100, width: 300 }, 100, 700)).toBe(true);
    expect(visiblePourLecture({ top: 200, bottom: 2200, height: 2000, width: 300 }, 100, 700)).toBe(true);
  });
});
