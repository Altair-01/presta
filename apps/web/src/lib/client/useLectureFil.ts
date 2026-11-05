'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Message } from '@presta/types';
import { visiblePourLecture } from './fil-messages';

type Refs = { conteneur: RefObject<HTMLDivElement | null>; composeur: RefObject<HTMLDivElement | null>; bas: RefObject<HTMLDivElement | null> };

/** Lecture après 600 ms réellement visibles, fenêtre active, hors en-tête et composeur collants. */
export function useLectureFil({ messages, compte, pret, marquerLus, conteneur, composeur, bas }: Refs & {
  messages: Message[] | null; compte: string; pret: boolean; marquerLus: (ids: string[]) => Promise<boolean>;
}) {
  const courants = useRef(messages);
  const suivreBas = useRef(true);
  const place = useRef(false);
  const precedent = useRef<string | undefined>(undefined);
  const cadre = useRef<number | undefined>(undefined);
  const ancre = useRef<{ element: HTMLElement; top: number } | null>(null);
  const mesurer = useRef<() => void>(() => {});
  const reessayerRef = useRef<() => void>(() => {});
  const [repere, setRepere] = useState<string | undefined>(undefined);
  const [horsVue, setHorsVue] = useState<{ haut: string[]; bas: string[] }>({ haut: [], bas: [] });
  const [echec, setEchec] = useState(false);
  const allerDernier = useCallback(() => {
    suivreBas.current = true;
    cancelAnimationFrame(cadre.current ?? 0);
    cadre.current = requestAnimationFrame(() => {
      bas.current?.scrollIntoView({ block: 'end', behavior: 'instant' });
      window.scrollBy({ top: (composeur.current?.getBoundingClientRect().height ?? 0) + 16, behavior: 'instant' });
      mesurer.current();
    });
  }, [bas, composeur]);
  const allerMessage = useCallback((id: string) => {
    const element = [...(conteneur.current?.querySelectorAll<HTMLElement>('[data-message-id]') ?? [])].find((e) => e.dataset.messageId === id);
    element?.scrollIntoView({ block: 'start', behavior: 'instant' });
    mesurer.current();
  }, [conteneur]);
  const conserverPosition = useCallback(() => {
    const haut = document.querySelector('.entete')?.getBoundingClientRect().bottom ?? 0;
    const element = [...(conteneur.current?.querySelectorAll<HTMLElement>('[data-message-id]') ?? [])].find((e) => e.getBoundingClientRect().bottom > haut);
    ancre.current = element ? { element, top: element.getBoundingClientRect().top } : null;
  }, [conteneur]);

  useLayoutEffect(() => {
    courants.current = messages;
    if (!pret || !messages || !conteneur.current) return;
    const dernier = messages.at(-1)?.id;
    if (!place.current) {
      place.current = true;
      const nonLu = messages.find((m) => m.auteur_id !== compte && !m.lu_le);
      setRepere(nonLu?.id);
      if (nonLu) {
        suivreBas.current = false;
        cadre.current = requestAnimationFrame(() => allerMessage(nonLu.id));
      } else allerDernier();
    } else if (ancre.current) {
      const a = ancre.current;
      ancre.current = null;
      window.scrollBy({ top: a.element.getBoundingClientRect().top - a.top, behavior: 'instant' });
    } else if (dernier !== precedent.current && suivreBas.current) allerDernier();
    precedent.current = dernier;
    mesurer.current();
  }, [messages, compte, pret, conteneur, allerDernier, allerMessage]);

  useEffect(() => {
    if (!pret) return;
    let actif = true;
    let attente: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    const depuis = new Map<string, number>();
    const enCours = new Set<string>();
    const refuses = new Set<string>();
    const limites = () => {
      const haut = Math.max(window.visualViewport?.offsetTop ?? 0, document.querySelector('.entete')?.getBoundingClientRect().bottom ?? 0);
      const vue = (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? window.innerHeight);
      return { haut, bas: Math.min(vue, composeur.current?.getBoundingClientRect().top ?? vue) };
    };
    const verifier = () => {
      if (!actif) return;
      clearTimeout(attente);
      const { haut, bas: bord } = limites();
      const elements = [...(conteneur.current?.querySelectorAll<HTMLElement>('[data-message-id]') ?? [])];
      const recus = new Set((courants.current ?? []).filter((m) => m.auteur_id !== compte && !m.lu_le).map((m) => m.id));
      const directions = { haut: [] as string[], bas: [] as string[] };
      const qualifies = new Set<string>();
      const pageActive = document.visibilityState === 'visible' && document.hasFocus()
        && !document.querySelector('dialog[open], [aria-modal="true"]');
      const maintenant = Date.now();
      for (const e of elements) {
        const id = e.dataset.messageId!;
        if (!recus.has(id)) continue;
        const rect = e.getBoundingClientRect();
        const visible = visiblePourLecture(rect, haut, bord);
        if (!visible) {
          if (rect.top < haut) directions.haut.push(id);
          else if (rect.bottom > bord) directions.bas.push(id);
        }
        if (pageActive && visible && !enCours.has(id) && !refuses.has(id)) {
          qualifies.add(id);
          if (!depuis.has(id)) depuis.set(id, maintenant);
        }
      }
      setHorsVue((a) => a.haut.join() === directions.haut.join() && a.bas.join() === directions.bas.join() ? a : directions);
      for (const id of depuis.keys()) if (!qualifies.has(id)) depuis.delete(id);
      const prets = [...depuis].filter(([, debut]) => maintenant - debut >= 600).map(([id]) => id);
      if (prets.length) {
        prets.forEach((id) => { enCours.add(id); depuis.delete(id); });
        void marquerLus(prets).catch(() => false).then((ok) => {
          if (!actif) return;
          prets.forEach((id) => { enCours.delete(id); if (!ok) refuses.add(id); });
          if (!ok) setEchec(true);
          programmer();
        });
      }
      const prochain = Math.min(...[...depuis.values()].map((debut) => Math.max(1, 600 - (maintenant - debut))));
      if (Number.isFinite(prochain)) attente = setTimeout(verifier, prochain);
    };
    const programmer = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(verifier); };
    mesurer.current = programmer;
    reessayerRef.current = () => { refuses.clear(); setEchec(false); programmer(); };
    const scroll = () => {
      const bord = limites().bas;
      suivreBas.current = (bas.current?.getBoundingClientRect().bottom ?? Infinity) <= bord + 64;
      programmer();
    };
    const inactif = () => { depuis.clear(); clearTimeout(attente); programmer(); };
    window.addEventListener('scroll', scroll, { passive: true, capture: true });
    window.addEventListener('resize', programmer);
    window.addEventListener('focus', programmer);
    window.addEventListener('blur', inactif);
    document.addEventListener('visibilitychange', inactif);
    window.visualViewport?.addEventListener('resize', programmer);
    const observer = new ResizeObserver(programmer);
    if (conteneur.current) observer.observe(conteneur.current);
    if (composeur.current) observer.observe(composeur.current);
    const modales = new MutationObserver(programmer);
    modales.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal'] });
    programmer();
    return () => {
      actif = false; clearTimeout(attente); cancelAnimationFrame(frame); cancelAnimationFrame(cadre.current ?? 0);
      observer.disconnect(); modales.disconnect(); mesurer.current = () => {}; reessayerRef.current = () => {};
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', programmer); window.removeEventListener('focus', programmer); window.removeEventListener('blur', inactif);
      document.removeEventListener('visibilitychange', inactif);
      window.visualViewport?.removeEventListener('resize', programmer);
    };
  }, [compte, pret, conteneur, composeur, bas, marquerLus]);

  return { repere, horsVue, echec, reessayer: () => reessayerRef.current(), allerMessage, allerDernier, conserverPosition };
}
