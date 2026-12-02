import type { ReactNode } from 'react';
import s from './illustration-vide.module.css';

export type SujetVide = 'recherche' | 'favoris' | 'reservations' | 'messages' | 'notifications' | 'fiche';

const COEUR = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z';

/** Un dessin au trait par sujet, sur une grille de 120 × 96 ; chaque trait a une longueur ramenée à 1.
 * Cœur et cloche sont dessinés sur une grille de 24, agrandie : leur trait de 1 y vaut 2,6. */
const DESSINS: Record<SujetVide, ReactNode> = {
  recherche: <><circle cx="55" cy="45" r="17" pathLength={1} /><path d="M67.5 57.5 81 71" pathLength={1} /></>,
  favoris: <g transform="translate(28.8 11) scale(2.6)" strokeWidth={1}><path d={COEUR} pathLength={1} /></g>,
  reservations: <><rect x="35" y="25" width="50" height="48" rx="10" pathLength={1} /><path d="M35 39h50" pathLength={1} /><path d="M48 19v10M72 19v10" pathLength={1} /><path d="M47 51h.01M60 51h.01M73 51h.01M47 62h.01M60 62h.01" pathLength={1} /></>,
  messages: <><path d="M42 24h36a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10H60L47 75l2-11h-7a10 10 0 0 1-10-10V34a10 10 0 0 1 10-10Z" pathLength={1} /><path d="M48 44h.01M60 44h.01M72 44h.01" pathLength={1} /></>,
  notifications: <g transform="translate(28.8 14.5) scale(2.6)" strokeWidth={1}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z" pathLength={1} /><path d="M10 21a2 2 0 0 0 4 0" pathLength={1} /></g>,
  fiche: <><rect x="36" y="22" width="48" height="54" rx="10" pathLength={1} /><circle cx="50" cy="38" r="6" pathLength={1} /><path d="M62 36h12M62 42h8" pathLength={1} /><path d="M46 56h28M46 65h18" pathLength={1} /></>,
};

/**
 * Le dessin d'un état vide (liste sans élément, recherche sans résultat) : un halo, le sujet tracé
 * au trait, un petit soleil. Il se trace une fois à l'affichage (CSS seul) ; fixe avec « réduire
 * les animations ». Décoratif : le titre et le texte de l'état vide disent tout.
 */
export function IllustrationVide({ sujet }: { sujet: SujetVide }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden="true" focusable="false" className={s.dessin}>
      <circle className={s.halo} cx="60" cy="48" r="42" />
      <g className={s.trait}>{DESSINS[sujet]}</g>
      <circle className={s.soleil} cx="93" cy="24" r="6.5" />
    </svg>
  );
}
