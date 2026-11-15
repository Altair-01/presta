import type { CSSProperties } from 'react';
import s from './devenir.module.css';

const apres = (ms: number) => ({ '--retard': `${ms}ms` }) as CSSProperties;
const ETOILE = 'M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z';

/**
 * Illustration de « Devenir prestataire » : la fiche du professionnel avec une photo de son
 * travail, le badge « vérifié » qui se pose, une demande qui arrive, un jour « libre ». Elle se
 * compose une fois à l'arrivée (CSS seul) ; un fondu avec « réduire les animations ». Décorative.
 */
export function Illustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 290" aria-hidden="true" focusable="false" className={`${s.scene} ${className ?? ''}`}>
      <defs>
        <radialGradient id="dp-halo">
          <stop offset="0" stopColor="#FFB877" stopOpacity="0.5" />
          <stop offset="1" stopColor="#FFB877" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dp-orange" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9F43" />
          <stop offset="1" stopColor="#FF6B3D" />
        </linearGradient>
        <linearGradient id="dp-soleil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFCA57" />
          <stop offset="1" stopColor="#FFA348" />
        </linearGradient>
        <clipPath id="dp-photo">
          <rect x="87" y="48" width="146" height="84" rx="14" />
        </clipPath>
      </defs>

      <circle className={s.halo} cx="160" cy="146" r="140" fill="url(#dp-halo)" />

      {/* La fiche, avec une photo de réalisation */}
      <g className={`${s.monte} ${s.ombre}`} style={apres(80)}>
        <rect x="75" y="36" width="170" height="214" rx="22" className={s.carte} />
        <g clipPath="url(#dp-photo)">
          <rect x="87" y="48" width="146" height="84" fill="url(#dp-orange)" />
          <circle cx="203" cy="76" r="14" fill="url(#dp-soleil)" />
          <path d="M87 132v-22c20-14 40-14 62-2s48 10 84-8v32z" fill="#fff" opacity="0.35" />
          <path d="M87 132v-10c30-10 60-6 90 0s40 2 56-4v14z" fill="#fff" opacity="0.5" />
        </g>
        <rect x="87" y="146" width="84" height="11" rx="5.5" className={s.encre} />
        <rect x="87" y="164" width="56" height="8" rx="4" className={s.encrePale} />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} transform={`translate(${84 + i * 20} 178) scale(0.82)`}>
            <path className={s.etoile} d={ETOILE} style={apres(600 + i * 60)} />
          </g>
        ))}
        <rect x="87" y="212" width="64" height="24" rx="12" className={s.prix} />
        <rect x="161" y="212" width="72" height="24" rx="12" fill="url(#dp-orange)" />
      </g>

      <g className={s.pose} style={apres(900)}>
        <circle cx="240" cy="42" r="21" fill="url(#dp-soleil)" stroke="#fff" strokeWidth="4" />
        <path className={s.coche} d="M231 42l6.5 6.5 12-13" pathLength={1} style={apres(1100)} />
      </g>

      {/* Une demande arrive */}
      <g transform="translate(196 126)">
        <g className={`${s.glisse} ${s.ombre}`} style={apres(1300)}>
          <rect width="118" height="50" rx="16" className={s.carte} />
          <circle cx="25" cy="25" r="11" fill="url(#dp-orange)" />
          <circle cx="25" cy="25" r="3.5" fill="#fff" />
          <rect x="45" y="15" width="56" height="8" rx="4" className={s.encre} />
          <rect x="45" y="29" width="36" height="7" rx="3.5" className={s.encrePale} />
        </g>
      </g>

      {/* Un jour « libre » du calendrier */}
      <g transform="translate(8 196)">
        <g className={`${s.monte} ${s.ombre}`} style={apres(1500)}>
          <rect width="112" height="50" rx="16" className={s.carte} />
          <circle cx="25" cy="25" r="11" className={s.librePale} />
          <circle cx="25" cy="25" r="5" className={s.libre} />
          <rect x="45" y="15" width="50" height="8" rx="4" className={s.encre} />
          <rect x="45" y="29" width="32" height="7" rx="3.5" className={s.encrePale} />
        </g>
      </g>
    </svg>
  );
}
